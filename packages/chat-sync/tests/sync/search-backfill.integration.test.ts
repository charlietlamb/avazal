import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import {
  chatConversation,
  chatMessage,
  chatWorkspace,
} from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import {
  type ChatWorkspaceId,
  toAccountId,
  toConversationId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import { it } from "@avazal/testing/effect-test";
import { and, count, eq, isNotNull, isNull } from "drizzle-orm";
import { Duration, Effect, Fiber, Schedule } from "effect";
import { ChatJobs } from "../../src/services/chat-jobs";
import { ChatSync } from "../../src/services/chat-sync";
import { connect, harness, runQueue, takeJobs } from "../harness";

const { alice, bob, general } = DEFAULT_WORKSPACE;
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
const UNJOINED = "C0UNJOINEDSEED";
const FULL = "C0FULLSEED";
const FULL_MESSAGES = 120;

const searchedIn = (workspaceId: ChatWorkspaceId) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ externalId: chatConversation.externalId })
        .from(chatConversation)
        .where(
          and(
            eq(chatConversation.workspaceId, workspaceId),
            isNotNull(chatConversation.searchProgressAt)
          )
        )
    )
  ).pipe(Effect.map((rows) => rows.map((row) => row.externalId)));

it.live(harness(false, { unlisted: true }), 10 * 60_000)(
  "search-first backfill",
  (it) => {
    it.effect(
      "search does not import history for a public channel the linked account has not joined",
      () =>
        Effect.gen(function* () {
          const fake = yield* SlackFake;
          yield* fake.setAutoEvents(false);
          const first = yield* connect("seed_public_bob", bob);
          yield* settleSearch;
          yield* takeJobs;
          const workspaceId = yield* workspaceIdOf(first.organizationId);
          yield* fake.addConversation({
            id: UNJOINED,
            kind: "public_channel",
            name: "unjoined-seed",
            members: [bob],
          });
          const sync = yield* ChatSync;
          yield* sync.handle({
            _tag: "ChatWorkspaceSync",
            workspaceId,
            accountId: toAccountId(first.accountId),
          });
          yield* takeJobs;
          expect((yield* storedIn(workspaceId, UNJOINED)).stored).toBe(0);
          yield* fake.post({
            channel: UNJOINED,
            user: bob,
            text: "publicly searchable but not joined by Alice",
          });
          const second = yield* connect("seed_public_alice", alice, first);
          yield* takeJobs;
          yield* sync.handle({
            _tag: "ChatWorkspaceSync",
            workspaceId,
            accountId: toAccountId(second.accountId),
          });
          yield* sync.handle({ _tag: "ChatBackfill", workspaceId });
          yield* takeJobs;

          expect(
            yield* fakeRequests("search.messages", alice)
          ).not.toHaveLength(0);
          expect((yield* storedIn(workspaceId, UNJOINED)).stored).toBe(0);
          expect(
            (yield* storedIn(workspaceId, DEFAULT_WORKSPACE.secret)).stored
          ).toBe(1);
        })
    );

    it.effect(
      "a second account skips conversations the first already seeded",
      () =>
        Effect.gen(function* () {
          const fake = yield* SlackFake;
          const aliceBefore = (yield* fakeRequests("search.messages", alice))
            .length;
          const bobBefore = (yield* fakeRequests("search.messages", bob))
            .length;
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
          const aliceFirst = (yield* fakeRequests("search.messages", alice))[
            aliceBefore
          ];
          const bobFirst = (yield* fakeRequests("search.messages", bob))[
            bobBefore
          ];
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

    it.effect(
      "a seed cut short by a rate limit keeps the conversations it filled",
      () =>
        Effect.gen(function* () {
          const fake = yield* SlackFake;
          yield* fake.setAutoEvents(false);
          yield* fake.addConversation({
            id: FULL,
            kind: "public_channel",
            name: "full",
            members: [alice],
          });
          for (let index = 0; index < FULL_MESSAGES; index += 1) {
            yield* fake.post({
              channel: FULL,
              user: alice,
              text: `full ${index}`,
            });
          }
          const linked = yield* connect("seed_rate_limited", alice);
          const workspaceId = yield* workspaceIdOf(linked.organizationId);
          const sync = yield* ChatSync;
          yield* Effect.forEach(
            (yield* takeJobs).filter((job) => job._tag === "ChatWorkspaceSync"),
            sync.handle,
            { discard: true }
          );
          yield* takeJobs;
          yield* fake.setLatency("1 second");
          const seeding = yield* Effect.fork(
            sync.handle({ _tag: "ChatBackfill", workspaceId })
          );
          yield* storedIn(workspaceId, FULL).pipe(
            Effect.repeat({
              schedule: Schedule.spaced("20 millis"),
              until: (found) => found.stored >= 50,
            })
          );
          yield* fake.rateLimit("search.messages", "10 minutes", { calls: 1 });
          const failed = yield* Fiber.join(seeding).pipe(
            Effect.flip,
            Effect.ensuring(fake.setLatency(0))
          );

          expect(failed._tag).toBe("RateLimited");
          expect(yield* searchedIn(workspaceId)).toEqual([FULL]);
        })
    );
  }
);
