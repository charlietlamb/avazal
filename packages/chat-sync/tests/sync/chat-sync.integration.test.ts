import { expect } from "bun:test";
import { encodeChatJob } from "@avazal/chat/domain/jobs";
import {
  ChatMembers,
  ChatWorkspaces,
} from "@avazal/chat/repositories/sealing/sealed-tables";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  chatAccount,
  chatConversation,
  chatMember,
  chatMembership,
  chatMessage,
  chatOperation,
  chatWorkspace,
} from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import {
  toConversationId,
  toExternalId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import { SLACK_PROVIDER_ID } from "@avazal/slack/transport/wire";
import { it } from "@avazal/testing/effect-test";
import { and, asc, eq, isNotNull, ne } from "drizzle-orm";
import {
  Clock,
  Duration,
  Effect,
  Exit,
  Option,
  TestClock,
  TestContext,
} from "effect";
import {
  ingestPayloads,
  MAX_SEALED_PAYLOAD_BYTES,
} from "../../src/repositories/ingest-payload";
import { ChatSync } from "../../src/services/chat-sync";
import { MemberResolve } from "../../src/services/directory/member-resolve";
import { ChatIngest } from "../../src/services/ingest/ingest";
import { Reconcile } from "../../src/services/reconcile/reconcile";
import { Sweep } from "../../src/services/reconcile/sweep";
import {
  connect,
  drainJobs,
  harness,
  queuedJobs,
  signed,
  takeJobs,
} from "../harness";

const { alice, bob, general, secret, dm } = DEFAULT_WORKSPACE;

const workspaceOf = (organizationId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;
    const rows = yield* Effect.promise(() =>
      db
        .select({
          id: chatWorkspace.id,
          name: chatWorkspace.name,
          status: chatWorkspace.status,
        })
        .from(chatWorkspace)
        .where(eq(chatWorkspace.organizationId, organizationId))
    );
    return yield* sealed.open(ChatWorkspaces, rows);
  });

const conversationsOf = (workspaceId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    return yield* Effect.promise(() =>
      db
        .select({
          externalId: chatConversation.externalId,
          kind: chatConversation.kind,
        })
        .from(chatConversation)
        .where(eq(chatConversation.workspaceId, workspaceId))
        .orderBy(asc(chatConversation.externalId))
    );
  });

const messageIdsOf = (workspaceId: string, conversationExternalId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const rows = yield* Effect.promise(() =>
      db
        .select({
          id: chatMessage.externalId,
          deletedAt: chatMessage.deletedAt,
        })
        .from(chatMessage)
        .innerJoin(
          chatConversation,
          eq(chatConversation.id, chatMessage.conversationId)
        )
        .where(
          and(
            eq(chatMessage.workspaceId, workspaceId),
            eq(chatConversation.externalId, conversationExternalId)
          )
        )
        .orderBy(asc(chatMessage.externalId))
    );
    return rows;
  });

const historyOf = (channel: string) =>
  Effect.gen(function* () {
    const fake = yield* SlackFake;
    const token = yield* fake.grantToken(alice);
    const response = yield* Effect.promise(() =>
      fetch(
        `${fake.apiUrl}/conversations.history?channel=${channel}&limit=200`,
        {
          headers: { authorization: `Bearer ${token}` },
        }
      ).then((reply) => reply.json() as Promise<{ messages: { ts: string }[] }>)
    );
    return response.messages.map((message) => message.ts).toSorted();
  });

const reconcileGeneral = (workspaceId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [conversation] = yield* Effect.promise(() =>
      db
        .select({ id: chatConversation.id })
        .from(chatConversation)
        .where(
          and(
            eq(chatConversation.workspaceId, workspaceId),
            eq(chatConversation.externalId, general)
          )
        )
    );
    yield* (yield* Reconcile).reconcile(toConversationId(conversation?.id));
    return yield* messageIdsOf(workspaceId, general);
  });

const connected = (slug: string) =>
  Effect.gen(function* () {
    const linked = yield* connect(slug, alice);
    yield* drainJobs();
    const [workspace] = yield* workspaceOf(linked.organizationId);
    if (workspace === undefined) {
      return yield* Effect.die("workspace missing");
    }
    return { ...linked, workspaceId: toWorkspaceId(workspace.id) };
  });

it.live(harness(true), 60_000)("chat sync against slack-fake", (it) => {
  it.effect("connect syncs members, conversations and every message", () =>
    Effect.gen(function* () {
      const linked = yield* connect("chatsync_connect", alice);
      const firstJobs = yield* takeJobs;
      expect(firstJobs.map((job) => job._tag)).toEqual(["ChatWorkspaceSync"]);
      const db = yield* Database;
      const [placeholder] = yield* workspaceOf(linked.organizationId);
      expect(placeholder?.status).toBe("connecting");

      const sync = yield* ChatSync;
      yield* Effect.forEach(firstJobs, sync.handle, { discard: true });
      const ran = yield* drainJobs();
      expect(ran).toContain("ChatRefreshReads");
      expect([
        ran.filter((tag) => tag === "ChatBackfill").length,
        ran.filter((tag) => tag === "ChatHistoryStep").length,
      ]).toEqual([1, 4]);

      const [workspace] = yield* workspaceOf(linked.organizationId);
      expect(workspace?.name).toBe("Fake Workspace");
      expect(workspace?.status).toBe("live");
      const workspaceId = workspace?.id ?? "";
      expect(yield* conversationsOf(workspaceId)).toEqual(
        [
          { externalId: general, kind: "channel" },
          { externalId: secret, kind: "private" },
          { externalId: dm, kind: "dm" },
        ].toSorted((a, b) => a.externalId.localeCompare(b.externalId))
      );

      const members = yield* Effect.promise(() =>
        db
          .select({ id: chatMember.externalId })
          .from(chatMember)
          .where(eq(chatMember.workspaceId, workspaceId))
          .orderBy(asc(chatMember.externalId))
      );
      expect(members.map((member) => member.id)).toEqual([
        alice,
        bob,
        "USLACK",
      ]);

      const stored = yield* messageIdsOf(workspaceId, general);
      const topLevel = yield* historyOf(general);
      for (const ts of topLevel) {
        expect(stored.map((row) => row.id)).toContain(ts);
      }
      const memberships = yield* Effect.promise(() =>
        db
          .select({ id: chatMembership.conversationId })
          .from(chatMembership)
          .innerJoin(
            chatConversation,
            eq(chatConversation.id, chatMembership.conversationId)
          )
          .where(eq(chatConversation.workspaceId, workspaceId))
      );
      expect(memberships.length).toBe(3);
    })
  );

  it.effect("a signed event lands once, duplicates and forgeries drop", () =>
    Effect.gen(function* () {
      const { workspaceId } = yield* connected("chatsync_events");
      const fake = yield* SlackFake;
      const ingest = yield* ChatIngest;
      yield* fake.setAutoEvents(false);
      const posted = yield* fake.post({
        channel: general,
        user: bob,
        text: "fresh from the webhook",
      });
      const now = yield* Clock.currentTimeMillis;
      const request = signed(posted.envelope, now);

      const first = yield* ingest.receive(SLACK_PROVIDER_ID, request, {
        trusted: false,
      });
      const retried = yield* ingest.receive(
        SLACK_PROVIDER_ID,
        signed(posted.envelope, now, 1),
        { trusted: false }
      );
      const forged = yield* ingest
        .receive(
          SLACK_PROVIDER_ID,
          { ...request, rawBody: request.rawBody.replace("fresh", "forged") },
          { trusted: false }
        )
        .pipe(Effect.flip);
      const stale = yield* ingest
        .receive(SLACK_PROVIDER_ID, signed(posted.envelope, now - 600_000), {
          trusted: false,
        })
        .pipe(Effect.flip);
      expect(first.applied).toBeGreaterThanOrEqual(1);
      expect(first.enqueued).toBe(0);
      expect(retried).toMatchObject({ applied: 0, enqueued: 0 });
      expect([forged._tag, stale._tag]).toEqual([
        "InvalidSignature",
        "InvalidSignature",
      ]);
      const stored = yield* messageIdsOf(workspaceId, general);
      expect(stored.map((row) => row.id)).toContain(posted.ts);
      for (const job of yield* queuedJobs) {
        expect(encodeChatJob(job).includes("fresh from the webhook")).toBe(
          false
        );
      }
    })
  );

  it.effect(
    "a sealed payload opens only for its own delivery and an oversized event is not enqueued",
    () =>
      Effect.gen(function* () {
        const { workspaceId } = yield* connected("chatsync_payload");
        const fake = yield* SlackFake;
        const ingest = yield* ChatIngest;
        const payloads = yield* ingestPayloads;
        yield* fake.setAutoEvents(false);
        const ref = { workspaceId, deliveryId: "Ev0OWN" };
        const sealed = yield* payloads.seal(ref, "payload body");
        const moved = yield* payloads
          .open({ workspaceId, deliveryId: "Ev0OTHER" }, sealed)
          .pipe(Effect.exit);

        const ingestJobs = Effect.map(
          queuedJobs,
          (jobs) => jobs.filter((job) => job._tag === "ChatIngest").length
        );
        const before = yield* ingestJobs;
        const huge = yield* fake.post({
          channel: general,
          user: bob,
          text: "y".repeat(MAX_SEALED_PAYLOAD_BYTES),
        });
        const received = yield* ingest.receive(
          SLACK_PROVIDER_ID,
          signed(huge.envelope, yield* Clock.currentTimeMillis),
          { trusted: false }
        );

        expect(yield* payloads.open(ref, sealed)).toEqual(
          Option.some("payload body")
        );
        expect(Exit.isFailure(moved)).toBe(true);
        expect(received.enqueued).toBe(0);
        expect(yield* ingestJobs).toBe(before);
      })
  );

  it.effect(
    "a thread reply counts at once and fetches replies off the event path",
    () =>
      Effect.gen(function* () {
        const { workspaceId } = yield* connected("chatsync_live_reply");
        const fake = yield* SlackFake;
        const ingest = yield* ChatIngest;
        const sync = yield* ChatSync;
        const db = yield* Database;
        yield* fake.setAutoEvents(false);
        const now = yield* Clock.currentTimeMillis;
        const root = yield* fake.post({
          channel: general,
          user: bob,
          text: "root for a live reply",
        });
        yield* ingest.receive(SLACK_PROVIDER_ID, signed(root.envelope, now), {
          trusted: false,
        });
        yield* drainJobs();
        const reply = yield* fake.post({
          channel: general,
          user: alice,
          text: "live reply",
          threadTs: root.ts,
        });
        yield* ingest.receive(SLACK_PROVIDER_ID, signed(reply.envelope, now), {
          trusted: false,
        });
        const followUps = yield* takeJobs;
        expect(new Set(followUps.map((job) => job._tag))).toEqual(
          new Set(["ChatFollowUps"])
        );
        yield* Effect.forEach(followUps, sync.handle, { discard: true });
        expect(new Set((yield* takeJobs).map((job) => job._tag))).toEqual(
          new Set(["ChatFetchReplies"])
        );
        const [stored] = yield* Effect.promise(() =>
          db
            .select({ replyCount: chatMessage.replyCount })
            .from(chatMessage)
            .where(
              and(
                eq(chatMessage.workspaceId, workspaceId),
                eq(chatMessage.externalId, root.ts)
              )
            )
        );
        expect(stored?.replyCount).toBe(1);
      })
  );

  it.effect("url verification answers the challenge", () =>
    Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis;
      const received = yield* (yield* ChatIngest).receive(
        SLACK_PROVIDER_ID,
        signed({ type: "url_verification", challenge: "abc123" }, now),
        { trusted: false }
      );
      expect(Option.getOrNull(received.challenge)).toBe("abc123");
    })
  );

  for (const [position, index] of [
    ["inside the newest page", 1],
    ["at the start of a complete history", 0],
  ] as const) {
    it.effect(`reconcile tombstones a missed delete ${position}`, () =>
      Effect.gen(function* () {
        const { workspaceId } = yield* connected(`chatsync_reconcile_${index}`);
        const fake = yield* SlackFake;
        const target = (yield* historyOf(general))[index] ?? "";
        yield* fake.setAutoEvents(false);
        yield* fake.remove(general, target);
        const stored = yield* reconcileGeneral(workspaceId);
        const row = stored.find((message) => message.id === target);
        expect(row?.deletedAt).not.toBeNull();
      })
    );
  }

  it.effect(
    "reconcile keeps messages before a newest page that has older history",
    () =>
      Effect.gen(function* () {
        const { workspaceId } = yield* connected("chatsync_reconcile_bounded");
        const fake = yield* SlackFake;
        yield* fake.setAutoEvents(false);
        yield* fake.setChaos({
          methods: ["conversations.history"],
          pageLimit: 1,
        });
        const stored = yield* reconcileGeneral(workspaceId).pipe(
          Effect.ensuring(fake.setChaos({}))
        );
        expect(stored.filter((message) => message.deletedAt !== null)).toEqual(
          []
        );
      })
  );

  it.effect("reconcile fetches thread replies the events missed", () =>
    Effect.gen(function* () {
      const { workspaceId } = yield* connected("chatsync_missed_replies");
      const fake = yield* SlackFake;
      const ingest = yield* ChatIngest;
      const sync = yield* ChatSync;
      const db = yield* Database;
      yield* fake.setAutoEvents(false);
      const now = yield* Clock.currentTimeMillis;
      const root = yield* fake.post({
        channel: general,
        user: bob,
        text: "root whose replies were missed",
      });
      yield* ingest.receive(SLACK_PROVIDER_ID, signed(root.envelope, now), {
        trusted: false,
      });
      yield* drainJobs();
      yield* Effect.forEach(
        ["first missed reply", "second missed reply"],
        (text) =>
          fake.post({ channel: general, user: alice, text, threadTs: root.ts }),
        { discard: true }
      );
      const [conversation] = yield* Effect.promise(() =>
        db
          .select({ id: chatConversation.id })
          .from(chatConversation)
          .where(
            and(
              eq(chatConversation.workspaceId, workspaceId),
              eq(chatConversation.externalId, general)
            )
          )
      );
      yield* (yield* Reconcile).reconcile(toConversationId(conversation?.id));
      const queued = yield* takeJobs;
      expect(
        queued.flatMap((job) =>
          job._tag === "ChatFetchReplies" ? [job.rootId] : []
        )
      ).toEqual([toExternalId(root.ts)]);
      yield* Effect.forEach(queued, sync.handle, { discard: true });
      const replies = yield* Effect.promise(() =>
        db
          .select({ id: chatMessage.externalId })
          .from(chatMessage)
          .where(
            and(
              eq(chatMessage.workspaceId, workspaceId),
              eq(chatMessage.threadRootId, root.ts),
              ne(chatMessage.externalId, root.ts)
            )
          )
      );
      expect(replies.length).toBe(2);
      yield* (yield* Reconcile).reconcile(toConversationId(conversation?.id));
      expect(
        (yield* takeJobs).filter((job) => job._tag === "ChatFetchReplies")
      ).toEqual([]);
    })
  );

  it.effect(
    "tokens_revoked pauses the account for a reconnect and keeps its data",
    () =>
      Effect.gen(function* () {
        const { workspaceId, accountId } = yield* connected("chatsync_revoke");
        const fake = yield* SlackFake;
        const db = yield* Database;
        const messages = Effect.promise(() =>
          db
            .select({ id: chatMessage.externalId })
            .from(chatMessage)
            .where(eq(chatMessage.workspaceId, workspaceId))
        );
        const before = yield* messages;
        const envelope = yield* fake.revoke(alice);
        const now = yield* Clock.currentTimeMillis;
        yield* (yield* ChatIngest).receive(
          SLACK_PROVIDER_ID,
          signed(envelope, now),
          { trusted: false }
        );
        yield* drainJobs();
        const accounts = yield* Effect.promise(() =>
          db
            .select({ status: chatAccount.status })
            .from(chatAccount)
            .where(eq(chatAccount.id, accountId ?? ""))
        );
        const workspaces = yield* Effect.promise(() =>
          db
            .select({ id: chatWorkspace.id })
            .from(chatWorkspace)
            .where(eq(chatWorkspace.id, workspaceId))
        );
        expect(accounts.map((row) => row.status)).toEqual(["reauth"]);
        expect(workspaces.length).toBe(1);
        expect((yield* messages).length).toBe(before.length);
      })
  );

  it.effect(
    "sweep resumes stuck connects and stalled backfills, skipping providers without an adapter",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const sweep = yield* Sweep;
        const now = yield* Clock.currentTimeMillis;
        const stuck = yield* connect("chatsync_sweep_stuck", alice);
        yield* takeJobs;
        const [placeholder] = yield* workspaceOf(stuck.organizationId);
        const stuckId = placeholder?.id ?? "";
        yield* Effect.promise(() =>
          db
            .update(chatWorkspace)
            .set({ updatedAt: new Date(now - Duration.toMillis("10 minutes")) })
            .where(eq(chatWorkspace.id, stuckId))
        );
        const { workspaceId } = yield* connected("chatsync_sweep_active");
        yield* Effect.promise(() =>
          db
            .update(chatConversation)
            .set({ latestMessageAt: new Date(now) })
            .where(eq(chatConversation.workspaceId, workspaceId))
        );
        const [account] = yield* Effect.promise(() =>
          db
            .select()
            .from(chatAccount)
            .where(eq(chatAccount.workspaceId, workspaceId))
        );
        if (!account) {
          return yield* Effect.dieMessage("Missing account");
        }
        yield* Effect.promise(() =>
          db.insert(chatOperation).values([
            {
              accountId: account.id,
              organizationId: account.organizationId,
              operationId: "expired-receipt",
              record: new Uint8Array([1]),
              createdAt: new Date(now - Duration.toMillis("31 days")),
            },
            {
              accountId: account.id,
              organizationId: account.organizationId,
              operationId: "current-receipt",
              record: new Uint8Array([2]),
              createdAt: new Date(now),
            },
          ])
        );
        const nextHour =
          now -
          (now % Duration.toMillis("1 hour")) +
          Duration.toMillis("1 hour");
        const sweptFor = (id: string, minute = 30) =>
          Effect.gen(function* () {
            yield* TestClock.setTime(
              nextHour + Duration.toMillis(Duration.minutes(minute))
            ).pipe(
              Effect.zipRight(sweep.sweep()),
              Effect.provide(TestContext.TestContext)
            );
            return (yield* takeJobs)
              .filter((job) => "workspaceId" in job && job.workspaceId === id)
              .map((job) => job._tag);
          });

        const routine = [
          "ChatPollPresence" as const,
          ...Array.from({ length: 3 }, () => "ChatReconcile" as const),
        ];
        const reopened = (
          set: Partial<typeof chatConversation.$inferInsert>,
          importMode: "all" | "selected" = "all"
        ) =>
          Effect.promise(async () => {
            await db
              .update(chatConversation)
              .set({ backfillCompletedAt: null, ...set })
              .where(eq(chatConversation.workspaceId, workspaceId));
            await db
              .update(chatWorkspace)
              .set({ importMode })
              .where(eq(chatWorkspace.id, workspaceId));
          });
        const idleSince = new Date(now - Duration.toMillis("10 minutes"));

        const receipts = Effect.promise(() =>
          db.select({ id: chatOperation.operationId }).from(chatOperation)
        ).pipe(Effect.map((rows) => rows.map((row) => row.id).toSorted()));

        expect(yield* sweptFor(stuckId)).toEqual(["ChatWorkspaceSync"]);
        expect(yield* receipts).toEqual(["current-receipt", "expired-receipt"]);
        expect(yield* sweptFor(stuckId, 0)).toEqual(["ChatWorkspaceSync"]);
        expect(yield* receipts).toEqual(["current-receipt"]);
        expect(yield* sweptFor(workspaceId)).toEqual(routine);
        yield* reopened({
          backfillProgressAt: idleSince,
          backfillPageToken: null,
        });
        expect(yield* sweptFor(workspaceId)).toEqual(routine);
        yield* reopened({
          backfillProgressAt: idleSince,
          backfillPageToken: "1.000000",
        });
        expect(yield* sweptFor(workspaceId)).toEqual([
          "ChatBackfill",
          ...routine,
        ]);
        yield* reopened(
          { backfillProgressAt: null, importEnabled: false },
          "selected"
        );
        expect(yield* sweptFor(workspaceId)).toEqual(["ChatPollPresence"]);
        yield* reopened({ importEnabled: true });
        expect(yield* sweptFor(workspaceId)).toEqual([
          "ChatBackfill",
          ...routine,
        ]);
        yield* Effect.promise(() =>
          db
            .update(chatWorkspace)
            .set({ provider: "teams" })
            .where(eq(chatWorkspace.id, workspaceId))
        );
        expect(yield* sweptFor(workspaceId)).toEqual([]);
      })
  );

  it.effect("rate limits with Retry-After are waited out", () =>
    Effect.gen(function* () {
      const fake = yield* SlackFake;
      yield* fake.rateLimit("users.list", "1 second", { calls: 1 });
      const { workspaceId } = yield* connected("chatsync_ratelimit");
      const calls = (yield* fake.requests()).filter(
        (request) => request.method === "users.list"
      );
      expect(calls.length).toBeGreaterThanOrEqual(2);
      const db = yield* Database;
      const members = yield* Effect.promise(() =>
        db
          .select({ id: chatMember.externalId })
          .from(chatMember)
          .where(
            and(
              eq(chatMember.workspaceId, workspaceId),
              isNotNull(chatMember.externalId)
            )
          )
      );
      expect(members.length).toBe(3);
    })
  );

  it.effect(
    "a roster follow-up for a channel Slack no longer has finishes without retrying",
    () =>
      Effect.gen(function* () {
        const { workspaceId } = yield* connected("chatsync_roster_gone");
        const ingest = yield* ChatIngest;
        const exit = yield* Effect.exit(
          ingest.followUps(workspaceId, [
            { _tag: "FetchRoster", conversationId: toExternalId("C0GONE") },
          ])
        );
        expect(Exit.isSuccess(exit)).toBe(true);
      })
  );
});

it.live(harness(false), 60_000)("unlisted history budget", (it) => {
  it.effect("a second history page within a minute is deferred", () =>
    Effect.gen(function* () {
      yield* connect("chatsync_unlisted", alice);
      const failure = yield* drainJobs().pipe(Effect.flip);
      expect(failure._tag).toBe("RateLimited");
      expect(
        failure._tag === "RateLimited" &&
          Duration.toSeconds(failure.retryAfter) > 30
      ).toBe(true);
    })
  );
});

it.live(harness(true), 60_000)("member avatars", (it) => {
  it.effect(
    "a member stored with one avatar url is refetched with every size",
    () =>
      Effect.gen(function* () {
        const { workspaceId } = yield* connected("chatsync_avatars");
        const db = yield* Database;
        const sealed = yield* SealedTables;
        const resolver = yield* MemberResolve;
        const bobRow = and(
          eq(chatMember.workspaceId, workspaceId),
          eq(chatMember.externalId, bob)
        );
        const bobImages = Effect.flatMap(
          Effect.promise(() =>
            db
              .select({
                workspaceId: chatMember.workspaceId,
                externalId: chatMember.externalId,
                avatarImages: chatMember.avatarImages,
              })
              .from(chatMember)
              .where(bobRow)
          ),
          (rows) => sealed.open(ChatMembers, rows)
        );
        expect((yield* bobImages)[0]?.avatarImages?.at(-1)?.url).toEndWith(
          "U0BOB_1024.png"
        );

        yield* Effect.promise(() =>
          db.update(chatMember).set({ avatarImages: null }).where(bobRow)
        );
        expect(yield* resolver.request(workspaceId, [alice, bob])).toBe(1);
        yield* drainJobs();

        expect(
          (yield* bobImages)[0]?.avatarImages?.map((image) => image.width)
        ).toEqual([72, 192, 512, 1024]);
        expect(yield* resolver.request(workspaceId, [alice, bob])).toBe(0);
      })
  );
});
