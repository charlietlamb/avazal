import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { DatabaseActivityLive } from "@avazal/db-client/database-activity";
import { DatabaseConfig } from "@avazal/db-client/database-config";
import { ListenerLive } from "@avazal/db-client/listener-live";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { refusingProxy } from "@avazal/testing/refusing-proxy";
import { sql } from "drizzle-orm";
import {
  Chunk,
  Context,
  Effect,
  Fiber,
  Layer,
  Redacted,
  Schema,
  Stream,
} from "effect";
import { CHAT_REALTIME_CHANNEL, RealtimeNotice } from "../src/domain/realtime";
import { CHAT_EVENTS_CHANNEL } from "../src/repositories/chat-events";
import { ChatHints, ChatHintsLive } from "../src/services/chat-hints";

const Harness = ChatHintsLive.pipe(Layer.provideMerge(TestDatabase));

const workspaceId = ChatWorkspaceId.make("chws_hints");
const conversationId = ConversationId.make("chcv_hints");
const memberId = ExternalId.make("U0HINTS");

const notify = (channel: string, payload: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.execute(sql`SELECT pg_notify(${channel}, ${payload})`)
    )
  );

const changed = (organizationId: string, seq: number) =>
  notify(
    CHAT_EVENTS_CHANNEL,
    JSON.stringify({ workspaceId, organizationId, seq })
  );

const typing = (organizationId: string) =>
  notify(
    CHAT_REALTIME_CHANNEL,
    Schema.encodeSync(RealtimeNotice)({
      organizationId,
      signal: {
        _tag: "Typing",
        workspaceId,
        conversationId,
        memberId,
      },
    })
  );

const dropListener = Effect.flatMap(Database, (db) =>
  Effect.promise(() =>
    db.execute(
      sql`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = current_database() AND query LIKE 'LISTEN %'`
    )
  ).pipe(
    Effect.zipRight(Effect.sleep("500 millis")),
    Effect.zipRight(Effect.promise(() => db.execute(sql`SELECT 1`)))
  )
);

const hintsThrough = (url: string) =>
  Layer.build(
    ChatHintsLive.pipe(
      Layer.provide(
        ListenerLive.pipe(
          Layer.provide(
            Layer.merge(
              Layer.succeed(DatabaseConfig, { url: Redacted.make(url) }),
              DatabaseActivityLive
            )
          )
        )
      )
    )
  ).pipe(Effect.map(Context.get(ChatHints)));

it.live(Harness, 30_000)("ChatHintsLive", (it) => {
  it.effect("passes only the subscriber's organization's hints", () =>
    Effect.gen(function* () {
      const hints = yield* ChatHints;
      const stream = yield* hints.subscribe("org_ours");
      const received = yield* Effect.fork(
        Stream.runCollect(Stream.take(stream, 2))
      );

      yield* changed("org_theirs", 1);
      yield* changed("org_ours", 2);
      yield* typing("org_theirs");
      yield* typing("org_ours");

      expect(Chunk.toReadonlyArray(yield* Fiber.join(received))).toEqual([
        { _tag: "Changed", workspaceId, seq: 2 },
        { _tag: "Typing", workspaceId, conversationId, memberId },
      ]);
    }).pipe(Effect.scoped)
  );

  it.effect("tells subscribers to resync after the listener reconnects", () =>
    Effect.gen(function* () {
      const hints = yield* ChatHints;
      const stream = yield* hints.subscribe("org_ours");
      const received = yield* Effect.fork(
        Stream.runCollect(Stream.take(stream, 3))
      );

      yield* changed("org_ours", 1);
      yield* Effect.sleep("200 millis");
      yield* dropListener;
      yield* Effect.sleep("2 seconds");
      yield* changed("org_ours", 2);

      expect(Chunk.toReadonlyArray(yield* Fiber.join(received))).toEqual([
        { _tag: "Changed", workspaceId, seq: 1 },
        { _tag: "Resync" },
        { _tag: "Changed", workspaceId, seq: 2 },
      ]);
    }).pipe(Effect.scoped)
  );

  it.effect("starts once a refused first connect is retried", () =>
    Effect.gen(function* () {
      const config = yield* DatabaseConfig;
      const proxy = yield* refusingProxy(Redacted.value(config.url), 1);
      const hints = yield* hintsThrough(proxy.url);
      const stream = yield* hints.subscribe("org_retry");
      const received = yield* Effect.fork(
        Stream.runCollect(Stream.take(stream, 1))
      );

      yield* changed("org_retry", 7);

      expect(Chunk.toReadonlyArray(yield* Fiber.join(received))).toEqual([
        { _tag: "Changed", workspaceId, seq: 7 },
      ]);
      expect(proxy.refused()).toBe(1);
    }).pipe(Effect.scoped)
  );
});
