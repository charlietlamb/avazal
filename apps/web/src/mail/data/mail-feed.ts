import {
  MailEventHeads,
  MailEventPage,
  MailHint,
  type StoredMailEvent,
} from "@avazal/schema/mail/api/events";
import { MailEvent, ThreadActionFailed } from "@avazal/schema/mail/events";
import { OutboxUpdate } from "@avazal/schema/mail/sending/outbox";
import { Option, Schema } from "effect";
import { takeResume, trackResume } from "@/data/device-cache/resume-points";
import { request } from "@/lib/network/api";
import {
  isResumableMailKey,
  type MailScope,
  widenScope,
} from "@/mail/data/mail-queries";

const ActionFailed = ThreadActionFailed.pipe(Schema.omit("accountId"));
export type ActionFailed = typeof ActionFailed.Type;

const decodeHint = Schema.decodeUnknownOption(Schema.parseJson(MailHint));
const decodeNotice = Schema.decodeUnknownOption(
  Schema.Union(
    Schema.TaggedStruct("outbox.updated", OutboxUpdate.fields),
    ActionFailed
  )
);
const decodeEvent = Schema.decodeUnknownOption(MailEvent);
const decodePage = Schema.decodeUnknownSync(MailEventPage);
const decodeHeads = Schema.decodeUnknownSync(MailEventHeads);
const FIRST_HINT_LOOKBACK = 100;
const RESUME_SCOPE = "mail";
const UNCHANGED: MailScope = new Set();

type EventPage = typeof MailEventPage.Type;
type Heads = typeof MailEventHeads.Type;

interface HeadsAt {
  readonly asked: number;
  readonly heads: Heads;
}

const fetchMailEvents = async (accountId: string, after: number) => {
  const params = new URLSearchParams({ accountId, after: String(after) });
  const response = await request(`/v1/mail/events/list?${params}`);
  return decodePage(await response.json());
};

const fetchMailHeads = async (): Promise<HeadsAt> => {
  const asked = Date.now();
  const response = await request("/v1/mail/events/heads");
  return { asked, heads: decodeHeads(await response.json()) };
};

let primed: Promise<HeadsAt> | null = null;
let feeds = 0;

export const primeMailFeed = () => {
  if (primed !== null || feeds > 0) {
    return;
  }
  const asking = fetchMailHeads();
  primed = asking;
  asking.catch(() => {
    if (primed === asking) {
      primed = null;
    }
  });
};

const nextHeads = () => {
  const early = primed;
  primed = null;
  return early ?? fetchMailHeads();
};

const touched = (event: MailEvent): MailScope => {
  switch (event._tag) {
    case "mailbox.imported":
      return "all";
    case "mailbox.relabeled":
      return event.threadIds === undefined ? "all" : new Set(event.threadIds);
    case "mailbox.status_changed":
    case "outbox.updated":
      return UNCHANGED;
    default:
      return event.threadId === undefined ? "all" : new Set([event.threadId]);
  }
};

export interface FeedListener {
  readonly failed: (failure: ActionFailed) => void;
  readonly updated: (update: OutboxUpdate) => void;
}

export interface MailFeedOptions {
  readonly fetchEvents: (
    accountId: string,
    after: number
  ) => Promise<EventPage>;
  readonly fetchHeads: () => Promise<HeadsAt>;
  readonly listener: FeedListener;
  readonly refresh: (olderThan: number, scope: MailScope) => void;
}

export const makeMailFeed = ({
  fetchEvents,
  fetchHeads,
  listener,
  refresh,
}: MailFeedOptions) => {
  const cursors = new Map<string, number>();
  let since = 0;
  let resumed = false;
  let closed = false;
  let queue: Promise<unknown> = Promise.resolve();

  const track = () =>
    trackResume(
      RESUME_SCOPE,
      isResumableMailKey,
      cursors.size === 0
        ? null
        : { since, through: Object.fromEntries(cursors) }
    );

  const apply = (
    scope: MailScope,
    through: ReadonlyMap<string, number>,
    every = false,
    olderThan = Date.now()
  ) => {
    if (closed) {
      return;
    }
    const moved =
      (every && through.size !== cursors.size) ||
      [...through].some(([accountId, seq]) => cursors.get(accountId) !== seq);
    if (scope === "all" || moved) {
      refresh(olderThan, scope);
    }
    if (every) {
      cursors.clear();
    }
    for (const [accountId, seq] of through) {
      cursors.set(accountId, seq);
    }
    track();
  };

  const deliver = ({ payload }: StoredMailEvent): MailScope => {
    Option.map(decodeNotice(payload), (notice) =>
      notice._tag === "outbox.updated"
        ? listener.updated(notice)
        : listener.failed(notice)
    );
    return Option.match(decodeEvent(payload), {
      onNone: () => "all",
      onSome: touched,
    });
  };

  const readUntil = async (accountId: string, from: number, target: number) => {
    let after = from;
    let scope: MailScope = UNCHANGED;
    while (after < target) {
      const { events } = await fetchEvents(accountId, after);
      const first = events[0]?.seq;
      if (first === undefined || first > after + 1) {
        scope = "all";
      }
      if (first === undefined) {
        return { scope, through: target };
      }
      for (const event of events) {
        scope = widenScope(scope, deliver(event));
      }
      after = events.at(-1)?.seq ?? after;
    }
    return { scope, through: after };
  };

  const catchUp = async () => {
    const { heads } = await fetchHeads();
    let scope: MailScope = UNCHANGED;
    const through = new Map<string, number>();
    for (const [accountId, head] of Object.entries(heads)) {
      const cursor = cursors.get(accountId);
      if (cursor === undefined || cursor > head) {
        scope = "all";
        through.set(accountId, head);
      } else {
        const read = await readUntil(accountId, cursor, head);
        scope = widenScope(scope, read.scope);
        through.set(accountId, read.through);
      }
    }
    apply(scope, through, true);
  };

  const baseline = async () => {
    const { asked, heads } = await fetchHeads();
    since = asked;
    apply("all", new Map(Object.entries(heads)), true, asked);
  };

  const hinted = async (accountId: string, seq: number) => {
    const cursor = cursors.get(accountId);
    if (cursor !== undefined && seq <= cursor) {
      return;
    }
    const read = await readUntil(
      accountId,
      cursor ?? Math.max(0, seq - FIRST_HINT_LOOKBACK),
      seq
    );
    apply(
      cursor === undefined ? "all" : read.scope,
      new Map([[accountId, read.through]])
    );
  };

  const enqueue = (task: () => Promise<void>) => {
    const run = queue.catch(() => undefined).then(task);
    queue = run;
    return run;
  };

  return {
    open: () => {
      closed = false;
      return enqueue(() => {
        if (!resumed) {
          resumed = true;
          const saved =
            takeResume<Readonly<Record<string, number>>>(RESUME_SCOPE);
          if (saved !== undefined) {
            since = saved.since;
            for (const [accountId, seq] of Object.entries(saved.through)) {
              cursors.set(accountId, seq);
            }
          }
        }
        return cursors.size === 0 ? baseline() : catchUp();
      });
    },
    hint: (data: unknown) =>
      Option.match(decodeHint(data), {
        onNone: () => Promise.resolve(),
        onSome: ({ accountId, seq }) => enqueue(() => hinted(accountId, seq)),
      }),
    close: () => {
      closed = true;
    },
  };
};

let refreshing: MailFeedOptions["refresh"] = () => undefined;
let shared: ReturnType<typeof makeMailFeed> | null = null;

export const connectMailFeed = (
  listener: FeedListener,
  refresh: MailFeedOptions["refresh"]
) => {
  feeds += 1;
  refreshing = refresh;
  shared ??= makeMailFeed({
    fetchEvents: fetchMailEvents,
    fetchHeads: nextHeads,
    listener,
    refresh: (olderThan, scope) => refreshing(olderThan, scope),
  });
  const feed = shared;
  return {
    ...feed,
    close: () => {
      feeds -= 1;
      feed.close();
    },
  };
};
