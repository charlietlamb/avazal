import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import {
  chatConversation,
  chatMessage,
  chatWorkspace,
} from "@avazal/db/schema";
import { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat-ids";
import { SlackFake } from "@avazal/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/slack-fake/default-workspace";
import { it } from "@avazal/testing/effect-test";
import { and, count, eq, isNull } from "drizzle-orm";
import { Duration, Effect, Schema } from "effect";
import { ChatJobs } from "../src/services/chat-jobs";
import { connect, harness, runQueue } from "./harness";

const { alice, bob, general } = DEFAULT_WORKSPACE;
const toConversationId = Schema.decodeUnknownSync(ConversationId);
const toWorkspaceId = Schema.decodeUnknownSync(ChatWorkspaceId);
const LONG = "C0LONG";
const LONG_MESSAGES = 160;

const fakeRequests = (method: string, userId?: string) =>
  Effect.map(
    Effect.flatMap(SlackFake, (fake) => fake.requests()),
    (requests) =>
      requests.filter(
        (request) =>
          request.method === method &&
          (userId === undefined || request.tokenUserId === userId)
      )
  );

const workspaceIdOf = (organizationId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [row] = yield* Effect.promise(() =>
      db
        .select({ id: chatWorkspace.id })
        .from(chatWorkspace)
        .where(eq(chatWorkspace.organizationId, organizationId))
    );
    return toWorkspaceId(row?.id);
  });

const storedIn = (workspaceId: ChatWorkspaceId, externalId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [row] = yield* Effect.promise(() =>
      db
        .select({
          id: chatConversation.id,
          stored: count(chatMessage.externalId),
        })
        .from(chatConversation)
        .leftJoin(
          chatMessage,
          and(
            eq(chatMessage.conversationId, chatConversation.id),
            isNull(chatMessage.deletedAt)
          )
        )
        .where(
          and(
            eq(chatConversation.workspaceId, workspaceId),
            eq(chatConversation.externalId, externalId)
          )
        )
        .groupBy(chatConversation.id)
    );
    return { id: toConversationId(row?.id), stored: row?.stored ?? 0 };
  });

const settle = runQueue(Effect.succeed(false), Duration.minutes(5));
const settleSearch = runQueue(
  Effect.succeed(false),
  Duration.minutes(5),
  (groupId) => groupId.endsWith(":history")
);
const BOB_ONLY = "C0BOBONLY";

it.live(harness(false, { unlisted: true }), 10 * 60_000)(
  "search-first backfill",
  (it) => {
    it.effect(
      "a second account skips conversations the first already seeded",
      () =>
        Effect.gen(function* () {
          const fake = yield* SlackFake;
          yield* fake.setAutoEvents(false);
          yield* fake.addConversation({
            id: BOB_ONLY,
            kind: "private_channel",
            name: "bob-only",
            members: [bob],
          });
          yield* fake.post({ channel: BOB_ONLY, user: bob, text: "only bob" });
          const first = yield* connect("seed_shared_alice", alice);
          yield* settleSearch;
          yield* connect("seed_shared_bob", bob, first);
          yield* settleSearch;
          const [aliceFirst] = yield* fakeRequests("search.messages", alice);
          const [bobFirst] = yield* fakeRequests("search.messages", bob);
          expect([
            aliceFirst?.params.query,
            String(bobFirst?.params.query).includes(`-in:<#${general}>`),
          ]).toEqual(["*", true]);
        })
    );

    it.effect(
      "an opened conversation gets an older search window, then one history page",
      () =>
        Effect.gen(function* () {
          const fake = yield* SlackFake;
          yield* fake.setAutoEvents(false);
          yield* fake.addConversation({
            id: LONG,
            kind: "public_channel",
            name: "long",
            members: [alice],
          });
          for (let index = 0; index < LONG_MESSAGES; index += 1) {
            yield* fake.post({
              channel: LONG,
              user: alice,
              text: `long ${index}`,
            });
          }
          const linked = yield* connect("seed_window", alice);
          yield* settleSearch;
          const workspaceId = yield* workspaceIdOf(linked.organizationId);
          const seeded = yield* storedIn(workspaceId, LONG);
          const historyBefore = (yield* fakeRequests("conversations.history"))
            .length;
          yield* (yield* ChatJobs).enqueue({
            _tag: "ChatBackfill",
            workspaceId,
            conversationId: seeded.id,
          });
          const ran = yield* settle;
          const opened = yield* storedIn(workspaceId, LONG);
          const historyAfter = (yield* fakeRequests("conversations.history"))
            .length;
          expect([
            seeded.stored >= 50,
            opened.stored - seeded.stored >= 50,
            historyAfter - historyBefore,
            Duration.toSeconds(ran) < 90,
          ]).toEqual([true, true, 1, true]);
        })
    );
  }
);
