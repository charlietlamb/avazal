import { MailEventPage, MailHint } from "@avazal/schema/mail";
import { ThreadAction } from "@avazal/schema/mail-ai";
import { OutboxUpdate } from "@avazal/schema/outbox";
import { Option, Schema } from "effect";
import { CHANGE_REJECTED_TOAST } from "@/errors/error-copy";
import { presentToast } from "@/errors/show-error-toast";
import { request } from "@/mail/mail-api";
import { sendTracker } from "@/mail/send-tracker";
import { threadActionWatch } from "@/mail/thread-action-watch";

const ActionFailed = Schema.TaggedStruct("thread.action_failed", {
  threadId: Schema.String,
  action: ThreadAction,
});
export type ActionFailed = typeof ActionFailed.Type;

const decodeHint = Schema.decodeUnknownOption(Schema.parseJson(MailHint));
const decodeEvent = Schema.decodeUnknownOption(
  Schema.Union(
    Schema.TaggedStruct("outbox.updated", OutboxUpdate.fields),
    ActionFailed
  )
);
const decodePage = Schema.decodeUnknownSync(MailEventPage);
const FIRST_HINT_LOOKBACK = 100;

type EventPage = typeof MailEventPage.Type;

const fetchMailEvents = async (accountId: string, after: number) => {
  const params = new URLSearchParams({ accountId, after: String(after) });
  const response = await request(`/v1/mail/events/list?${params}`);
  return decodePage(await response.json());
};

export interface FeedListener {
  readonly failed: (failure: ActionFailed) => void;
  readonly updated: (update: OutboxUpdate) => void;
  readonly watching: () => boolean;
}

export const makeMailFeed = (
  listener: FeedListener,
  fetchEvents: (accountId: string, after: number) => Promise<EventPage>
) => {
  const cursors = new Map<string, number>();
  const queues = new Map<string, Promise<unknown>>();

  const catchUp = async (accountId: string, target: number) => {
    let after =
      cursors.get(accountId) ?? Math.max(0, target - FIRST_HINT_LOOKBACK);
    if (!listener.watching()) {
      cursors.set(accountId, Math.max(after, target));
      return;
    }
    while (after < target) {
      const { events } = await fetchEvents(accountId, after);
      for (const event of events) {
        Option.map(decodeEvent(event.payload), (decoded) =>
          decoded._tag === "outbox.updated"
            ? listener.updated(decoded)
            : listener.failed(decoded)
        );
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

export const mailHint = makeMailFeed(
  {
    failed: ({ threadId }) => {
      if (threadActionWatch.watches(threadId)) {
        presentToast(CHANGE_REJECTED_TOAST);
      }
    },
    updated: sendTracker.updated,
    watching: () => sendTracker.watching() || threadActionWatch.watching(),
  },
  fetchMailEvents
);
