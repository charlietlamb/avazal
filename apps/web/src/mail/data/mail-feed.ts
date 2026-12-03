import {
  MailEventHeads,
  MailEventPage,
  MailHint,
} from "@avazal/schema/mail/api/events";
import { MailEvent, ThreadActionFailed } from "@avazal/schema/mail/events";
import { OutboxUpdate } from "@avazal/schema/mail/sending/outbox";
import { Effect, Option, Schema } from "effect";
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
const Notice = Schema.Union(
  Schema.TaggedStruct("outbox.updated", OutboxUpdate.fields),
  ActionFailed
);
type Notice = typeof Notice.Type;
const decodeNotice = Schema.decodeUnknownOption(Notice);
const decodeEvent = Schema.decodeUnknownOption(MailEvent);
const decodePage = Schema.decodeUnknownSync(MailEventPage);
const decodeHeads = Schema.decodeUnknownSync(MailEventHeads);
const FIRST_HINT_LOOKBACK = 100;
const MAILBOX_CONCURRENCY = 3;
const RESUME_SCOPE = "mail";
const UNCHANGED: MailScope = new Set();

type EventPage = typeof MailEventPage.Type;
type Heads = typeof MailEventHeads.Type;

interface HeadsAt {
  readonly asked: number;
  readonly heads: Heads;
}

const fetchMailEvents = async (
  accountId: string,
  after: number,
  signal: AbortSignal
) => {
  const params = new URLSearchParams({ accountId, after: String(after) });
  const response = await request(`/v1/mail/events/list?${params}`, { signal });
  return decodePage(await response.json());
};

const fetchMailHeads = async (signal?: AbortSignal): Promise<HeadsAt> => {
  const asked = Date.now();
  const response = await request("/v1/mail/events/heads", { signal });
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

const nextHeads = (signal: AbortSignal) => {
  const early = primed;
  primed = null;
  return early ?? fetchMailHeads(signal);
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
    after: number,
    signal: AbortSignal
  ) => Promise<EventPage>;
  readonly fetchHeads: (signal: AbortSignal) => Promise<HeadsAt>;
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
  let connection = new AbortController();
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

  const deliver = (notice: Notice) =>
    notice._tag === "outbox.updated"
      ? listener.updated(notice)
      : listener.failed(notice);

  const readUntil = async (
    accountId: string,
    from: number,
    target: number,
    signal: AbortSignal,
    onNotice: (notice: Notice) => void
  ) => {
    let after = from;
    let scope: MailScope = UNCHANGED;
    while (after < target) {
      signal.throwIfAborted();
      const { events } = await fetchEvents(accountId, after, signal);
      signal.throwIfAborted();
      const first = events[0]?.seq;
      if (first === undefined || first > after + 1) {
        scope = "all";
      }
      if (first === undefined) {
        return { scope, through: target };
      }
      for (const { payload } of events) {
        signal.throwIfAborted();
        Option.map(decodeNotice(payload), onNotice);
        scope = widenScope(
          scope,
          Option.match(decodeEvent(payload), {
            onNone: () => "all",
            onSome: touched,
          })
        );
      }
      after = events.at(-1)?.seq ?? after;
    }
    return { scope, through: after };
  };

  const catchUp = async (signal: AbortSignal) => {
    const { heads } = await fetchHeads(signal);
    signal.throwIfAborted();
    let failedAt = Number.POSITIVE_INFINITY;
    const reads = await Effect.runPromise(
      Effect.forEach(
        Object.entries(heads),
        ([accountId, head], index) =>
          Effect.promise(async () => {
            if (signal.aborted || index > failedAt) {
              return null;
            }
            const notices: Notice[] = [];
            const cursor = cursors.get(accountId);
            try {
              const read =
                cursor === undefined || cursor > head
                  ? { scope: "all" as const, through: head }
                  : await readUntil(accountId, cursor, head, signal, (notice) =>
                      notices.push(notice)
                    );
              return { accountId, notices, read };
            } catch (error) {
              failedAt = Math.min(failedAt, index);
              return { error, notices };
            }
          }),
        { concurrency: MAILBOX_CONCURRENCY }
      )
    );
    signal.throwIfAborted();
    let scope: MailScope = UNCHANGED;
    const through = new Map<string, number>();
    for (const result of reads) {
      if (result === null) {
        continue;
      }
      for (const notice of result.notices) {
        signal.throwIfAborted();
        deliver(notice);
      }
      if ("error" in result) {
        throw result.error;
      }
      scope = widenScope(scope, result.read.scope);
      through.set(result.accountId, result.read.through);
    }
    signal.throwIfAborted();
    apply(scope, through, true);
  };

  const baseline = async (signal: AbortSignal) => {
    const { asked, heads } = await fetchHeads(signal);
    signal.throwIfAborted();
    since = asked;
    apply("all", new Map(Object.entries(heads)), true, asked);
  };

  const hinted = async (
    accountId: string,
    seq: number,
    signal: AbortSignal
  ) => {
    const cursor = cursors.get(accountId);
    if (cursor !== undefined && seq <= cursor) {
      return;
    }
    const read = await readUntil(
      accountId,
      cursor ?? Math.max(0, seq - FIRST_HINT_LOOKBACK),
      seq,
      signal,
      deliver
    );
    signal.throwIfAborted();
    apply(
      cursor === undefined ? "all" : read.scope,
      new Map([[accountId, read.through]])
    );
  };

  const enqueue = (task: (signal: AbortSignal) => Promise<void>) => {
    const { signal } = connection;
    const run = queue
      .catch(() => undefined)
      .then(async () => {
        if (signal.aborted) {
          return;
        }
        try {
          await task(signal);
        } catch (error) {
          if (!signal.aborted) {
            throw error;
          }
        }
      });
    queue = run;
    return run;
  };

  return {
    open: () => {
      if (connection.signal.aborted) {
        connection = new AbortController();
      }
      return enqueue((signal) => {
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
        return cursors.size === 0 ? baseline(signal) : catchUp(signal);
      });
    },
    hint: (data: unknown) =>
      Option.match(decodeHint(data), {
        onNone: () => Promise.resolve(),
        onSome: ({ accountId, seq }) =>
          enqueue((signal) => hinted(accountId, seq, signal)),
      }),
    close: () => {
      connection.abort();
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
