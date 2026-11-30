import {
  CHAT_EVENT_PAGE,
  type ChatEventPage,
} from "@avazal/schema/chat/api/events";
import type { StoredChatEvent } from "@avazal/schema/chat/chat";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { ChatChangedFrame } from "@avazal/schema/chat/live-events";
import { QueryClient, type QueryKey } from "@tanstack/react-query";
import { Schema } from "effect";
import fc from "fast-check";
import { chatKeys } from "@/chat/data/chat-keys";
import { connectChatEvents } from "@/chat/realtime/chat-event-stream";
import { forgetResumes } from "@/data/device-cache/resume-points";
import type { EventStreamSource } from "@/lib/network/event-stream";

export const SYNC_SEED = 20_261_129;

const workspaceId = ChatWorkspaceId.make("chws_fuzz");
const LOOKBACK = 100;
const CONNECTING = 0;

export type Step =
  | { readonly _tag: "burst"; readonly size: number; readonly twice: boolean }
  | { readonly _tag: "drop" }
  | { readonly _tag: "reopen" }
  | { readonly _tag: "replay"; readonly pick: number }
  | { readonly _tag: "settle" };

const step: fc.Arbitrary<Step> = fc.oneof(
  {
    arbitrary: fc.record({
      _tag: fc.constant("burst" as const),
      size: fc.oneof(
        fc.integer({ min: 1, max: 30 }),
        fc.integer({ min: 101, max: 700 })
      ),
      twice: fc.boolean(),
    }),
    weight: 4,
  },
  { arbitrary: fc.constant({ _tag: "drop" as const }), weight: 1 },
  { arbitrary: fc.constant({ _tag: "reopen" as const }), weight: 1 },
  {
    arbitrary: fc.record({
      _tag: fc.constant("replay" as const),
      pick: fc.nat(),
    }),
    weight: 1,
  },
  { arbitrary: fc.constant({ _tag: "settle" as const }), weight: 3 }
);

export const sessions = fc.tuple(
  fc.scheduler(),
  fc.array(step, { maxLength: 25 })
);

const conversationAt = (seq: number) => ConversationId.make(`chcv_${seq}`);

const storedAt = (seq: number): StoredChatEvent => ({
  seq,
  conversationId: conversationAt(seq),
  event: {
    _tag: "message.upserted",
    conversationId: conversationAt(seq),
    messageId: ExternalId.make(`${seq}.0`),
  },
  createdAt: new Date(seq),
});

const fakeServer = () => {
  const log: StoredChatEvent[] = [];
  let connection: number | undefined;
  const list = (after: number): ChatEventPage => {
    const events = log
      .filter(({ seq }) => seq > after)
      .slice(0, CHAT_EVENT_PAGE);
    const last = events.at(-1)?.seq ?? 0;
    return {
      events,
      through:
        events.length < CHAT_EVENT_PAGE ? Math.max(last, log.length) : last,
    };
  };
  return {
    list,
    head: () => log.length,
    append: (size: number) => {
      for (let index = 0; index < size; index += 1) {
        log.push(storedAt(log.length + 1));
      }
    },
    reconnect: () => {
      connection = undefined;
    },
    frames: () => {
      const sent: string[] = [];
      let after = connection ?? Math.max(0, log.length - LOOKBACK);
      while (log.length > after) {
        const { events, through } = list(after);
        after = through;
        sent.push(
          JSON.stringify(
            Schema.encodeSync(ChatChangedFrame)({
              workspaceId,
              seq: through,
              events,
              arrived: [],
            })
          )
        );
        if (events.length < CHAT_EVENT_PAGE) {
          break;
        }
      }
      connection = after;
      return sent;
    },
  };
};

interface Refresh {
  readonly at: number;
  readonly key: QueryKey;
}

const all = JSON.stringify(chatKeys.workspace(workspaceId));

const covered = (refreshes: readonly Refresh[], seq: number) => {
  const own = JSON.stringify(
    chatKeys.messages(workspaceId, conversationAt(seq))
  );
  return refreshes.some(
    ({ at, key }) =>
      at >= seq && (JSON.stringify(key) === own || JSON.stringify(key) === all)
  );
};

const fakeSource = (): EventStreamSource => ({
  readyState: CONNECTING,
  addEventListener: () => undefined,
  close: () => undefined,
  onerror: null,
  onmessage: null,
  onopen: null,
});

export interface SessionResult {
  readonly catchUps: number;
  readonly events: number;
  readonly missed: readonly number[];
  readonly refetchedAll: number;
}

export const simulateSession = async (
  scheduler: fc.Scheduler,
  steps: readonly Step[]
): Promise<SessionResult> => {
  forgetResumes();
  const server = fakeServer();
  const refreshes: Refresh[] = [];
  const frames: string[] = [];
  let catchUps = 0;
  const queryClient = new QueryClient();
  queryClient.invalidateQueries = (filters) => {
    refreshes.push({ at: server.head(), key: filters?.queryKey ?? [] });
    return Promise.resolve();
  };
  const source = fakeSource();
  const close = connectChatEvents({
    create: () => source,
    fetchProfile: () => Promise.reject(new Error("unused")),
    listEvents: (after) => {
      catchUps += 1;
      return scheduler.schedule(Promise.resolve(server.list(after)));
    },
    queryClient,
    workspaceId,
  });
  let connected = true;
  const deliver = (data: string) =>
    source.onmessage?.({ data } as MessageEvent);
  const push = (twice: boolean) => {
    for (const frame of connected ? server.frames() : []) {
      frames.push(frame);
      deliver(frame);
      if (twice) {
        deliver(frame);
      }
    }
  };
  const reopen = () => {
    connected = true;
    server.reconnect();
    source.onopen?.(new Event("open"));
  };
  const drain = async () => {
    await Bun.sleep(0);
    while (scheduler.count() > 0) {
      await scheduler.waitAll();
      await Bun.sleep(0);
    }
  };
  source.onopen?.(new Event("open"));
  await drain();
  const start = server.head();
  const baselineCatchUps = catchUps;
  for (const next of steps) {
    if (next._tag === "burst") {
      server.append(next.size);
      push(next.twice);
    } else if (next._tag === "drop") {
      connected = false;
    } else if (next._tag === "reopen") {
      reopen();
    } else if (next._tag === "replay") {
      const old = frames[next.pick % Math.max(1, frames.length)];
      if (old !== undefined && connected) {
        deliver(old);
      }
    } else if (scheduler.count() > 0) {
      await scheduler.waitOne();
    }
  }
  if (!connected) {
    reopen();
  }
  await drain();
  push(false);
  await drain();
  close();
  const events = server.head() - start;
  return {
    catchUps: catchUps - baselineCatchUps,
    events,
    refetchedAll: refreshes.filter(({ key }) => JSON.stringify(key) === all)
      .length,
    missed: Array.from(
      { length: events },
      (_, index) => start + index + 1
    ).filter((seq) => !covered(refreshes, seq)),
  };
};
