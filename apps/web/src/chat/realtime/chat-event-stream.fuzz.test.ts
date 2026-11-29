import { beforeEach, expect, spyOn, test } from "bun:test";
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

const workspaceId = ChatWorkspaceId.make("chws_fuzz");
const LOOKBACK = 100;
const CONNECTING = 0;

type Step =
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
    frame: () => {
      const head = log.length;
      const after = connection ?? Math.max(0, head - LOOKBACK);
      if (head <= after) {
        return null;
      }
      const { events, through } = list(after);
      connection = Math.max(head, through);
      return events.length === 0
        ? null
        : JSON.stringify(
            Schema.encodeSync(ChatChangedFrame)({
              workspaceId,
              seq: connection,
              events,
              arrived: [],
            })
          );
    },
  };
};

interface Refresh {
  readonly at: number;
  readonly key: QueryKey;
}

const covered = (refreshes: readonly Refresh[], seq: number) => {
  const own = JSON.stringify(
    chatKeys.messages(workspaceId, conversationAt(seq))
  );
  const all = JSON.stringify(chatKeys.workspace(workspaceId));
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

beforeEach(forgetResumes);

test("every event survives drops, replays, duplicates and floods", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.scheduler(),
      fc.array(step, { maxLength: 25 }),
      async (scheduler, steps) => {
        const server = fakeServer();
        const refreshes: Refresh[] = [];
        const frames: string[] = [];
        const queryClient = new QueryClient();
        spyOn(queryClient, "invalidateQueries").mockImplementation(
          (filters) => {
            refreshes.push({ at: server.head(), key: filters?.queryKey ?? [] });
            return Promise.resolve();
          }
        );
        const source = fakeSource();
        const close = connectChatEvents({
          create: () => source,
          fetchProfile: () => Promise.reject(new Error("unused")),
          listEvents: (after) =>
            scheduler.schedule(Promise.resolve(server.list(after))),
          queryClient,
          workspaceId,
        });
        let connected = true;
        const deliver = (data: string) =>
          source.onmessage?.({ data } as MessageEvent);
        const push = (twice: boolean) => {
          const frame = connected ? server.frame() : null;
          if (frame !== null) {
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
          while (scheduler.count() > 0) {
            await scheduler.waitAll();
            await Bun.sleep(0);
          }
        };
        source.onopen?.(new Event("open"));
        await drain();
        const start = server.head();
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
        const missed = Array.from(
          { length: server.head() - start },
          (_, index) => start + index + 1
        ).filter((seq) => !covered(refreshes, seq));
        expect(missed).toEqual([]);
      }
    ),
    { seed: 20_261_129, numRuns: 150 }
  );
}, 60_000);
