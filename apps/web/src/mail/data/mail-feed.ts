import { MailEventPage, MailHint } from "@avazal/schema/mail/api/events";
import { ThreadActionFailed } from "@avazal/schema/mail/events";
import { OutboxUpdate } from "@avazal/schema/mail/sending/outbox";
import { Option, Schema } from "effect";
import { CHANGE_REJECTED_TOAST } from "@/errors/error-copy";
import { presentToast } from "@/errors/show-error-toast";
import { request } from "@/lib/network/api";
import { sendTracker } from "@/mail/sending/send-tracker";
import { threadActionWatch } from "@/mail/threads/thread-action-watch";

const ActionFailed = ThreadActionFailed.pipe(Schema.omit("accountId"));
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

  const deliver = ({ events }: EventPage) => {
    for (const event of events) {
      Option.map(decodeEvent(event.payload), (decoded) =>
        decoded._tag === "outbox.updated"
          ? listener.updated(decoded)
          : listener.failed(decoded)
      );
    }
  };

  const readUntil = async (accountId: string, from: number, target: number) => {
    let after = from;
    cursors.set(accountId, after);
    while (after < target) {
      const page = await fetchEvents(accountId, after);
      deliver(page);
      const last = page.events.at(-1)?.seq;
      if (last === undefined) {
        cursors.set(accountId, Number.isFinite(target) ? target : after);
        return;
      }
      after = last;
      cursors.set(accountId, after);
    }
  };

  const catchUp = (accountId: string, target: number) => {
    const after =
      cursors.get(accountId) ?? Math.max(0, target - FIRST_HINT_LOOKBACK);
    if (!listener.watching()) {
      cursors.set(accountId, Math.max(after, target));
      return Promise.resolve();
    }
    return readUntil(accountId, after, target);
  };

  const enqueue = (accountId: string, task: () => Promise<void>) => {
    const run = (queues.get(accountId) ?? Promise.resolve())
      .catch(() => undefined)
      .then(task);
    queues.set(accountId, run);
    return run;
  };

  return {
    hint: (data: unknown) => {
      const hint = Option.getOrNull(decodeHint(data));
      if (hint === null) {
        return Promise.resolve();
      }
      return enqueue(hint.accountId, () => catchUp(hint.accountId, hint.seq));
    },
    resume: async () => {
      if (!listener.watching()) {
        return;
      }
      await Promise.all(
        [...cursors.keys()].map((accountId) =>
          enqueue(accountId, () =>
            readUntil(
              accountId,
              cursors.get(accountId) ?? 0,
              Number.POSITIVE_INFINITY
            )
          )
        )
      );
    },
  };
};

export const mailFeed = makeMailFeed(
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
