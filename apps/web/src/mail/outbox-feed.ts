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
  const seen = new Map<string, number>();
  return async (data: unknown) => {
    const hint = Option.getOrNull(decodeHint(data));
    if (hint === null) {
      return;
    }
    const after =
      seen.get(hint.accountId) ?? Math.max(0, hint.seq - FIRST_HINT_LOOKBACK);
    seen.set(hint.accountId, Math.max(after, hint.seq));
    if (hint.seq <= after || !tracker.watching()) {
      return;
    }
    const page = await fetchEvents(hint.accountId, after);
    for (const event of page.events) {
      Option.map(decodeUpdate(event.payload), tracker.updated);
    }
  };
};

export const outboxHint = makeOutboxFeed(sendTracker, fetchMailEvents);
