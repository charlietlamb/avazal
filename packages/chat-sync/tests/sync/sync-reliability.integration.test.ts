import { expect } from "bun:test";
import type { ChatJob } from "@avazal/chat/domain/jobs";
import { RateBudgetsUnlimited } from "@avazal/chat/repositories/rate-budgets";
import { Database } from "@avazal/db/client";
import {
  chatConversation,
  chatMembership,
  chatMessage,
  chatRateBudget,
  chatWorkspace,
} from "@avazal/db/schema";
import { SlackFake } from "@avazal/fakes/slack/slack-fake";
import { DEFAULT_WORKSPACE } from "@avazal/fakes/slack/workspace/default-workspace";
import {
  toAccountId,
  toConversationId,
  toExternalId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import { SLACK_PROVIDER_ID } from "@avazal/slack/transport/wire";
import { it } from "@avazal/testing/effect-test";
import { and, eq, isNull } from "drizzle-orm";
import { Clock, Duration, Effect, Option } from "effect";
import { BackfillStore } from "../../src/services/backfill/backfill-store";
import { ChatSync } from "../../src/services/chat-sync";
import { ROSTER_CHUNK } from "../../src/services/directory/directory-sync";
import { HISTORY_REFUSAL_WINDOW } from "../../src/services/history-refusals";
import { ChatIngest } from "../../src/services/ingest/ingest";
import {
  Sweep,
  THROTTLED_RECONCILES_PER_WORKSPACE,
} from "../../src/services/reconcile/sweep";
import { SweepStore } from "../../src/services/reconcile/sweep-store";
import {
  breakEnqueue,
  connect,
  drainJobs,
  harness,
  signed,
  takeJobs,
} from "../harness";

const { alice, bob, general, secret, team } = DEFAULT_WORKSPACE;

const workspaceIdOf = (organizationId: string) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const [row] = yield* Effect.promise(() =>
      db
        .select({ id: chatWorkspace.id })
        .from(chatWorkspace)
        .where(eq(chatWorkspace.organizationId, organizationId))
    );
    if (row === undefined) {
      return yield* Effect.dieMessage("workspace missing");
    }
    return toWorkspaceId(row.id);
  });

const syncOnly = (slug: string) =>
  Effect.gen(function* () {
    const linked = yield* connect(slug, alice);
    const sync = yield* ChatSync;
    const first = yield* takeJobs;
    yield* Effect.forEach(
      first.filter((job) => job._tag === "ChatWorkspaceSync"),
      sync.handle,
      { discard: true }
    );
    const workspaceId = yield* workspaceIdOf(linked.organizationId);
    return { ...linked, workspaceId, queued: yield* takeJobs };
  });

const calls = (method: string) =>
  Effect.map(
    Effect.flatMap(SlackFake, (fake) => fake.requests()),
    (logged) => logged.filter((request) => request.method === method)
  );

const tagsFor = (jobs: readonly ChatJob[], workspaceId: string) =>
  jobs
    .filter((job) => "workspaceId" in job && job.workspaceId === workspaceId)
    .map((job) => job._tag);

it.live(harness(true), 60_000)("history refusal selection", (it) => {
  it.effect(
    "sweep and backfill selection suppress history refusals for only 24 hours",
    () =>
      Effect.gen(function* () {
        const { workspaceId } = yield* syncOnly("reliability_refusal_window");
        const db = yield* Database;
        const sweeps = yield* SweepStore;
        const backfills = yield* BackfillStore;
        const now = yield* Clock.currentTimeMillis;
        yield* Effect.promise(() =>
          db
            .update(chatConversation)
            .set({
              latestMessageAt: new Date(now),
              backfillCompletedAt: new Date(now),
              backfillProgressAt: null,
            })
            .where(eq(chatConversation.workspaceId, workspaceId))
        );
        const [target] = yield* Effect.promise(() =>
          db
            .update(chatConversation)
            .set({
              backfillCompletedAt: null,
              backfillPageToken: null,
            })
            .where(
              and(
                eq(chatConversation.workspaceId, workspaceId),
                eq(chatConversation.externalId, general)
              )
            )
            .returning({ id: chatConversation.id })
        );
        const conversationId = toConversationId(target?.id);
        const cases = [
          { refusedAt: null, eligible: true },
          { refusedAt: new Date(now), eligible: false },
          {
            refusedAt: new Date(
              now - Duration.toMillis(HISTORY_REFUSAL_WINDOW)
            ),
            eligible: true,
          },
        ];
        for (const { refusedAt, eligible } of cases) {
          yield* Effect.promise(() =>
            db
              .update(chatConversation)
              .set({ historyRefusedAt: refusedAt })
              .where(eq(chatConversation.id, conversationId))
          );
          const active = yield* sweeps.active(now, [SLACK_PROVIDER_ID]);
          expect(
            active.some((row) => row.conversationId === conversationId)
          ).toBe(eligible);
          const stalled = yield* sweeps.stalledBackfills(now, [
            SLACK_PROVIDER_ID,
          ]);
          expect(stalled.some((row) => row.id === workspaceId)).toBe(eligible);
          const next = yield* backfills.next(
            workspaceId,
            Option.some(conversationId),
            true
          );
          expect(Option.isSome(next)).toBe(eligible);
        }
      })
  );
});

it.live(harness(true), 60_000)("chat sync reliability", (it) => {
  it.effect(
    "a delivery whose enqueue fails is released so the provider retry lands",
    () =>
      Effect.gen(function* () {
        const linked = yield* connect("reliability_release", alice);
        yield* drainJobs();
        const workspaceId = yield* workspaceIdOf(linked.organizationId);
        const fake = yield* SlackFake;
        const ingest = yield* ChatIngest;
        yield* fake.setAutoEvents(false);
        const posted = yield* fake.post({
          channel: general,
          user: bob,
          text: "survives a queue outage",
        });
        const now = yield* Clock.currentTimeMillis;

        yield* breakEnqueue(true);
        const failed = yield* ingest
          .receive(SLACK_PROVIDER_ID, signed(posted.envelope, now), {
            trusted: false,
          })
          .pipe(Effect.ensuring(breakEnqueue(false)), Effect.flip);
        const retried = yield* ingest.receive(
          SLACK_PROVIDER_ID,
          signed(posted.envelope, now, 1),
          { trusted: false }
        );
        const again = yield* ingest.receive(
          SLACK_PROVIDER_ID,
          signed(posted.envelope, now, 2),
          { trusted: false }
        );

        expect(failed._tag).toBe("Transient");
        expect(retried.enqueued).toBe(1);
        expect(again.enqueued).toBe(0);
        yield* drainJobs();
        const db = yield* Database;
        const conversation = yield* Effect.promise(() =>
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
        expect(conversation.length).toBe(1);
      })
  );

  it.effect(
    "a single account link syncs that account without relisting the workspace",
    () =>
      Effect.gen(function* () {
        const first = yield* connect("reliability_first", alice);
        yield* drainJobs();
        const workspaceId = yield* workspaceIdOf(first.organizationId);
        const second = yield* connect("reliability_second", bob, {
          organizationId: first.organizationId,
        });
        yield* takeJobs;
        const usersBefore = (yield* calls("users.list")).length;
        const listedBefore = (yield* calls("users.conversations")).length;

        yield* (yield* ChatSync).handle({
          _tag: "ChatWorkspaceSync",
          workspaceId,
          accountId: toAccountId(second.accountId),
        });

        const queued = yield* takeJobs;
        const listed = (yield* calls("users.conversations")).slice(
          listedBefore
        );
        expect((yield* calls("users.list")).length).toBe(usersBefore);
        expect(listed.length).toBeGreaterThan(0);
        expect(new Set(listed.map((request) => request.tokenUserId))).toEqual(
          new Set([bob])
        );
        expect(tagsFor(queued, workspaceId)).not.toContain("ChatSyncRosters");
        const db = yield* Database;
        const memberships = yield* Effect.promise(() =>
          db
            .select({ id: chatMembership.conversationId })
            .from(chatMembership)
            .where(eq(chatMembership.accountId, toAccountId(second.accountId)))
        );
        expect(memberships.length).toBeGreaterThan(0);
      })
  );

  it.effect(
    "a sync leaves channels the provider dropped the account from without an event",
    () =>
      Effect.gen(function* () {
        const linked = yield* connect("reliability_unlisted", alice);
        yield* drainJobs();
        const workspaceId = yield* workspaceIdOf(linked.organizationId);
        const accountId = toAccountId(linked.accountId);
        const db = yield* Database;
        const liveIn = (externalId: string) =>
          Effect.promise(() =>
            db
              .select({ id: chatMembership.conversationId })
              .from(chatMembership)
              .innerJoin(
                chatConversation,
                eq(chatConversation.id, chatMembership.conversationId)
              )
              .where(
                and(
                  eq(chatMembership.accountId, accountId),
                  eq(chatConversation.externalId, externalId),
                  isNull(chatMembership.leftAt)
                )
              )
          );
        expect(yield* liveIn(secret)).toHaveLength(1);

        const fake = yield* SlackFake;
        yield* fake.setAutoEvents(false);
        yield* fake.leave({ channel: secret, user: alice });
        yield* fake.setAutoEvents(true);
        yield* (yield* ChatSync).handle({
          _tag: "ChatWorkspaceSync",
          workspaceId,
          accountId,
        });

        expect(yield* liveIn(secret)).toHaveLength(0);
        expect(yield* liveIn(general)).toHaveLength(1);
      })
  );

  it.effect(
    "a message in an unseen channel is retried when its lookup fails",
    () =>
      Effect.gen(function* () {
        const linked = yield* connect("reliability_unseen", alice);
        yield* drainJobs();
        const workspaceId = yield* workspaceIdOf(linked.organizationId);
        const fake = yield* SlackFake;
        const sync = yield* ChatSync;
        const channel = yield* fake.addConversation({
          id: "C0UNSEENRETRY",
          kind: "public_channel",
          name: "unseen-retry",
          members: [alice, bob],
        });
        yield* fake.setAutoEvents(false);
        const posted = yield* fake.post({
          channel,
          user: bob,
          text: "arrives while Slack is down",
        });
        yield* fake.setAutoEvents(true);
        yield* (yield* ChatIngest).receive(
          SLACK_PROVIDER_ID,
          signed(posted.envelope, yield* Clock.currentTimeMillis),
          { trusted: false }
        );
        const [ingest] = (yield* takeJobs).filter(
          (job) => job._tag === "ChatIngest" && job.workspaceId === workspaceId
        );
        if (ingest === undefined) {
          return yield* Effect.dieMessage("ingest not queued");
        }
        yield* Effect.forEach(
          [1, 2, 3, 4],
          () => fake.failNext("conversations.info", 503),
          { discard: true }
        );
        const db = yield* Database;
        const stored = Effect.promise(() =>
          db
            .select({ id: chatMessage.externalId })
            .from(chatMessage)
            .where(
              and(
                eq(chatMessage.workspaceId, workspaceId),
                eq(chatMessage.externalId, posted.ts)
              )
            )
        );

        const failed = yield* sync.handle(ingest).pipe(Effect.flip);

        expect(failed._tag).toBe("Transient");
        expect(yield* stored).toEqual([]);
        yield* sync.handle(ingest);
        expect(yield* stored).toEqual([{ id: posted.ts }]);
      })
  );

  it.effect(
    "a transient history failure leaves the backfill open for the retry",
    () =>
      Effect.gen(function* () {
        const { workspaceId } = yield* syncOnly("reliability_history_retry");
        const db = yield* Database;
        const fake = yield* SlackFake;
        const sync = yield* ChatSync;
        const backfillOf = Effect.promise(() =>
          db
            .select({
              id: chatConversation.id,
              progressAt: chatConversation.backfillProgressAt,
              completedAt: chatConversation.backfillCompletedAt,
            })
            .from(chatConversation)
            .where(
              and(
                eq(chatConversation.workspaceId, workspaceId),
                eq(chatConversation.externalId, general)
              )
            )
        ).pipe(Effect.map(([row]) => row));
        const before = yield* backfillOf;
        if (before === undefined) {
          return yield* Effect.dieMessage("general missing");
        }
        const step: ChatJob = {
          _tag: "ChatHistoryStep",
          workspaceId,
          conversationId: toConversationId(before.id),
        };
        yield* Effect.forEach(
          [1, 2, 3, 4],
          () => fake.failNext("conversations.history", 503),
          { discard: true }
        );

        const failed = yield* sync.handle(step).pipe(Effect.flip);

        expect(failed._tag).toBe("Transient");
        expect(yield* backfillOf).toEqual(before);
        yield* sync.handle(step);
        expect((yield* backfillOf)?.completedAt).not.toBeNull();
      })
  );
});

const rosterJobs = Effect.map(takeJobs, (jobs) =>
  jobs.filter((job) => job._tag === "ChatSyncRosters")
);

const rosterStep = (job: ChatJob) =>
  Effect.gen(function* () {
    const before = (yield* calls("conversations.members")).length;
    yield* Effect.flatMap(ChatSync, (sync) => sync.handle(job));
    const fetched = (yield* calls("conversations.members"))
      .slice(before)
      .map((request) => String(request.params.channel));
    return { fetched, next: yield* rosterJobs };
  });

const rosterPass = (job: ChatJob) =>
  Effect.gen(function* () {
    const fetched: string[] = [];
    let next: ChatJob | undefined = job;
    while (next !== undefined) {
      const step: {
        readonly fetched: readonly string[];
        readonly next: readonly ChatJob[];
      } = yield* rosterStep(next);
      fetched.push(...step.fetched);
      expect(step.next.length).toBeLessThanOrEqual(1);
      next = step.next[0];
    }
    return fetched;
  });

const addRosterChannels = (prefix: string) =>
  Effect.flatMap(SlackFake, (fake) =>
    Effect.forEach(
      Array.from({ length: ROSTER_CHUNK + 1 }, (_, index) => index),
      (index) =>
        fake.addConversation({
          id: `${prefix}${index}`,
          kind: "public_channel",
          name: `${prefix.toLowerCase()}-${index}`,
          members: [alice, bob],
        }),
      { discard: true }
    )
  );

const firstRosterJob = (queued: readonly ChatJob[]) => {
  const [rosters] = queued.filter((job) => job._tag === "ChatSyncRosters");
  return rosters === undefined
    ? Effect.dieMessage("rosters not queued")
    : Effect.succeed(rosters);
};

it.live(harness(true, {}, RateBudgetsUnlimited), 60_000)(
  "chunked rosters",
  (it) => {
    it.effect("member rosters continue after the last channel of a chunk", () =>
      Effect.gen(function* () {
        yield* addRosterChannels("C0ROSTER");
        const { workspaceId, queued } = yield* syncOnly("reliability_rosters");
        const first = yield* rosterStep(yield* firstRosterJob(queued));
        const last = [...first.fetched].sort().at(-1);
        if (last === undefined) {
          return yield* Effect.dieMessage("no rosters fetched");
        }
        const after = toExternalId(last);
        expect(first.fetched).toHaveLength(ROSTER_CHUNK);
        expect(first.next).toEqual([
          { _tag: "ChatSyncRosters", workspaceId, after },
        ]);

        const [continued] = first.next;
        if (continued === undefined) {
          return yield* Effect.dieMessage("rosters did not continue");
        }
        const rest = yield* rosterPass(continued);
        expect(rest.length).toBeGreaterThan(0);
        expect(rest.length).toBeLessThan(ROSTER_CHUNK);
        expect(rest.every((channel) => channel > after)).toBe(true);
        expect(new Set([...first.fetched, ...rest]).size).toBe(
          first.fetched.length + rest.length
        );
      })
    );

    it.effect(
      "a roster job queued with an offset still runs to completion",
      () =>
        Effect.gen(function* () {
          yield* addRosterChannels("C0LEGACY");
          const { workspaceId, queued } = yield* syncOnly(
            "reliability_rosters_offset"
          );
          const full = yield* rosterPass(yield* firstRosterJob(queued));
          const resumed = yield* rosterPass({
            _tag: "ChatSyncRosters",
            workspaceId,
            offset: 1,
          });
          expect(full.length).toBeGreaterThan(ROSTER_CHUNK + 1);
          expect(new Set(full).size).toBe(full.length);
          expect([...resumed].sort()).toEqual([...full].sort().slice(1));
        })
    );
  }
);

it.live(harness(false), 60_000)("throttled history backlog", (it) => {
  it.effect(
    "the sweep caps reconciles per throttled workspace and skips a backed-up one",
    () =>
      Effect.gen(function* () {
        const { workspaceId } = yield* syncOnly("reliability_sweep");
        const db = yield* Database;
        const sweep = yield* Sweep;
        const now = yield* Clock.currentTimeMillis;
        yield* Effect.promise(() =>
          db
            .update(chatConversation)
            .set({ latestMessageAt: new Date(now) })
            .where(eq(chatConversation.workspaceId, workspaceId))
        );
        const swept = Effect.gen(function* () {
          yield* sweep.sweep();
          return tagsFor(yield* takeJobs, workspaceId).filter(
            (tag) => tag === "ChatReconcile"
          );
        });

        expect((yield* swept).length).toBe(THROTTLED_RECONCILES_PER_WORKSPACE);
        yield* Effect.promise(() =>
          db.insert(chatRateBudget).values({
            provider: SLACK_PROVIDER_ID,
            workspaceExternalId: team,
            bucket: "unlisted:conversations.history",
            nextAt: new Date(now + Duration.toMillis("10 minutes")),
          })
        );
        expect(yield* swept).toEqual([]);
      })
  );

  it.effect(
    "a history job waiting past the stale limit is dropped instead of deferred",
    () =>
      Effect.gen(function* () {
        const { workspaceId } = yield* syncOnly("reliability_stale");
        const db = yield* Database;
        const sync = yield* ChatSync;
        const now = yield* Clock.currentTimeMillis;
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
        yield* Effect.promise(() =>
          db
            .insert(chatRateBudget)
            .values({
              provider: SLACK_PROVIDER_ID,
              workspaceExternalId: team,
              bucket: "unlisted:conversations.history",
              nextAt: new Date(now + Duration.toMillis("10 minutes")),
            })
            .onConflictDoNothing()
        );
        const reconcile = (queuedAt: number): ChatJob => ({
          _tag: "ChatReconcile",
          workspaceId,
          conversationId: toConversationId(conversation?.id),
          queuedAt,
        });

        const fresh = yield* sync.handle(reconcile(now)).pipe(Effect.flip);
        expect(fresh._tag).toBe("RateLimited");
        yield* sync.handle(reconcile(now - Duration.toMillis("40 minutes")));
      })
  );
});
