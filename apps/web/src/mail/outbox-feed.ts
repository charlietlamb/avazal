import { MailEventPage, MailHint } from "@avazal/schema/mail";
import { OutboxUpdate } from "@avazal/schema/outbox";
import { Option, Schema } from "effect";
import { request } from "@/mail/mail-api";
import { type SendTracker, sendTracker } from "@/mail/send-tracker";

const decodeHint = Schema.decodeUnknownOption(Schema.parseJson(MailHint));
const decodeUpdate = Schema.decodeUnknownOption(
  Schema.TaggedStruct("outbox.updated", OutboxUpdate.fields)
);
const decodePage = Schema.decodeUnknownSync(MailEventPage);
const FIRST_HINT_LOOKBACK = 100;

type EventPage = typeof MailEventPage.Type;

const fetchMailEvents = async (accountId: string, after: number) => {
  const params = new URLSearchParams({ accountId, after: String(after) });
  const response = await request(`/v1/mail/events/list?${params}`);
  return decodePage(await response.json());
};

export const makeOutboxFeed = (
  tracker: Pick<SendTracker, "updated" | "watching">,
  fetchEvents: (accountId: string, after: number) => Promise<EventPage>
) => {
  const cursors = new Map<string, number>();
  const queues = new Map<string, Promise<unknown>>();

  const catchUp = async (accountId: string, target: number) => {
    let after =
      cursors.get(accountId) ?? Math.max(0, target - FIRST_HINT_LOOKBACK);
    if (!tracker.watching()) {
      cursors.set(accountId, Math.max(after, target));
      return;
    }
    while (after < target) {
      const { events } = await fetchEvents(accountId, after);
      for (const event of events) {
        Option.map(decodeUpdate(event.payload), tracker.updated);
      }
      after = events.at(-1)?.seq ?? target;
      cursors.set(accountId, after);
    }
  };

  return (data: unknown) => {
    const hint = Option.getOrNull(decodeHint(data));
    if (hint === null) {
      return Promise.resolve();
    }
    const run = (queues.get(hint.accountId) ?? Promise.resolve())
      .catch(() => undefined)
      .then(() => catchUp(hint.accountId, hint.seq));
    queues.set(hint.accountId, run);
    return run;
  };
};

export const outboxHint = makeOutboxFeed(sendTracker, fetchMailEvents);
