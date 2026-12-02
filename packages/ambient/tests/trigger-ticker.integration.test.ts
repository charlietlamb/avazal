import { expect } from "bun:test";
import { Billing, billingOff } from "@avazal/billing/ports/billing";
import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { Database, DatabaseLive } from "@avazal/db/client";
import { DatabaseConfig } from "@avazal/db/config";
import { trigger, user } from "@avazal/db/schema";
import { type Envelope, JobQueueError } from "@avazal/jobs";
import { dedupHash } from "@avazal/jobs/dedup-hash";
import type {
  ScheduleWhen,
  Trigger,
  TriggerDraft,
} from "@avazal/schema/ambient/triggers/trigger";
import type { Weekday } from "@avazal/schema/calendar/scheduling";
import type { Member } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { seedMember, seedOrganization } from "@avazal/testing/fixtures";
import { TestDatabase } from "@avazal/testing/test-database";
import { eq, sql } from "drizzle-orm";
import {
  Array as Arr,
  Chunk,
  Clock,
  ConfigProvider,
  Duration,
  Effect,
  Exit,
  Fiber,
  Layer,
  Metric,
  Option,
  Redacted,
  Schema,
  TestClock,
  TestContext,
} from "effect";
import {
  AmbientJob,
  ambientDedupOf,
  ambientGroupOf,
  FireTrigger,
} from "../src/domain/jobs";
import { sendAt, spreadSeconds } from "../src/domain/triggers/schedule";
import { AmbientQueue } from "../src/ports/ambient-queue";
import {
  type DueSlot,
  TriggerStore,
  TriggerStoreLive,
} from "../src/repositories/trigger-store";
import { TriggerDispatch } from "../src/services/dispatch/trigger-dispatch";
import { AmbientNotices } from "../src/services/notices/notices";
import { TriggerBacklog } from "../src/services/trigger-backlog";
import {
  CLAIM_CHUNK,
  skippedSlots,
  TriggerTicker,
  TriggerTickerLive,
} from "../src/services/trigger-ticker";

const WEEKDAYS: readonly [Weekday, ...Weekday[]] = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
];

const MONDAY_NINE = Date.parse("2026-11-30T09:00:00Z");
const EIGHT_AM = Date.parse("2026-11-30T08:00:00Z");
const SLOT = new Date(MONDAY_NINE);

const minutes = (count: number) => Duration.toMillis(Duration.minutes(count));
const seconds = (count: number) => Duration.toMillis(Duration.seconds(count));

const batches: { at: number; envelopes: Envelope[] }[] = [];
const queue = { failing: false };
const unentitled = new Set<string>();
const entitledUsers = new Map<string, string>();
const entitlementChecks: { id: string; entityId?: string }[] = [];

const FakeBilling = Layer.succeed(
  Billing,
  Billing.of({
    ...billingOff("tests"),
    entitled: ({ id, entityId }, entitlement) =>
      Effect.sync(() => {
        entitlementChecks.push({
          id,
          ...(entityId === undefined ? {} : { entityId }),
        });
        return (
          !(entitlement === "triggers" && unentitled.has(id)) ||
          (entityId !== undefined && entitledUsers.get(id) === entityId)
        );
      }),
  })
);

const encodeJob = Schema.encodeSync(Schema.parseJson(AmbientJob));

const envelopeOf =
  (at: number) =>
  (job: AmbientJob): Envelope => ({
    body: encodeJob(job),
    groupId: ambientGroupOf(job),
    deduplicationId: ambientDedupOf(job, at, dedupHash).id,
  });

const FakeQueue = Layer.succeed(
  AmbientQueue,
  AmbientQueue.of({
    enqueue: (jobs) =>
      queue.failing
        ? Effect.fail(new JobQueueError({ reason: "queue down", cause: null }))
        : Effect.flatMap(Clock.currentTimeMillis, (at) =>
            Effect.sync(() => {
              batches.push({ at, envelopes: jobs.map(envelopeOf(at)) });
            })
          ),
  })
);

const NoNativeDispatch = Layer.mock(TriggerDispatch, {});
const NoResend = Layer.mock(AmbientNotices, { resend: Effect.succeed(0) });
const NoRequeue = Layer.mock(TriggerBacklog, { requeue: Effect.succeed(0) });

const BUDGET = ConfigProvider.fromMap(
  new Map([["TRIGGER_TICK_BUDGET", "20 seconds"]])
).pipe(ConfigProvider.orElse(ConfigProvider.fromEnv));

const TickerTestLive = TriggerTickerLive.pipe(
  Layer.provideMerge(TriggerStoreLive),
  Layer.provideMerge(FakeQueue),
  Layer.provideMerge(FakeBilling),
  Layer.provideMerge(NoResend),
  Layer.provide(NoNativeDispatch),
  Layer.provideMerge(NoRequeue),
  Layer.provideMerge(CryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase),
  Layer.provide(Layer.setConfigProvider(BUDGET))
);

const RESCAN_PLAN = [
  "enable_hashjoin",
  "enable_mergejoin",
  "enable_material",
  "enable_hashagg",
  "enable_sort",
]
  .map((setting) => `-c ${setting}=off`)
  .join(" ");

const RescanningStore = TriggerStoreLive.pipe(
  Layer.provide(DatabaseLive),
  Layer.provide(
    Layer.effect(
      DatabaseConfig,
      Effect.map(DatabaseConfig, (config) => {
        const url = new URL(Redacted.value(config.url));
        url.searchParams.set("options", RESCAN_PLAN);
        return { ...config, url: Redacted.make(url.toString()) };
      })
    )
  )
);

const decodeJob = Schema.decodeUnknownSync(Schema.parseJson(AmbientJob));
const isFire = Schema.is(FireTrigger);

const exec = <A>(run: (db: typeof Database.Service) => Promise<A>) =>
  Effect.flatMap(Database, (db) => Effect.promise(() => run(db)));

const reset = Effect.sync(() => {
  batches.length = 0;
  queue.failing = false;
  unentitled.clear();
  entitledUsers.clear();
  entitlementChecks.length = 0;
}).pipe(
  Effect.zipRight(
    exec((db) => db.delete(trigger).where(eq(trigger.kind, "schedule")))
  )
);

const clockAt = (millis: number) => TestClock.setTime(millis);

const schedule = (at = "09:00"): ScheduleWhen => ({
  _tag: "Schedule",
  days: WEEKDAYS,
  at,
  reads: [],
});

const draftOf = (name: string, at = "09:00"): TriggerDraft => ({
  name,
  scope: "personal",
  when: schedule(at),
  agent: { _tag: "Avazal" },
  prompt: "Summarise what I missed.",
  routes: [],
});

const owner = (slug: string, timeZone: string | null = "UTC") =>
  Effect.gen(function* () {
    const member = yield* seedOrganization(slug);
    yield* exec((db) =>
      db.update(user).set({ timeZone }).where(eq(user.id, member.userId))
    );
    return member;
  });

const create = (member: Member, name: string, at?: string) =>
  Effect.flatMap(TriggerStore, (store) =>
    store.insert(member, draftOf(name, at))
  );

const slotOf = (target: Trigger) =>
  exec((db) =>
    db
      .select({ next: trigger.nextRunAt, lease: trigger.leaseUntil })
      .from(trigger)
      .where(eq(trigger.id, target.id))
  ).pipe(Effect.map((rows) => rows[0] ?? { next: null, lease: null }));

const claim = (limit = CLAIM_CHUNK) =>
  Effect.flatMap(TriggerStore, (store) => store.claimDue(limit));

const pending = <A, E>(fiber: Fiber.Fiber<A, E>) =>
  Effect.yieldNow().pipe(
    Effect.zipRight(Effect.all([TestClock.sleeps(), Fiber.poll(fiber)])),
    Effect.repeat({
      until: ([sleeps, exit]) =>
        Chunk.isNonEmpty(sleeps) || Option.isSome(exit),
    })
  );

const settled = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.gen(function* () {
    const fiber = yield* Effect.fork(effect);
    yield* Effect.iterate(yield* pending(fiber), {
      while: ([, exit]) => Option.isNone(exit),
      body: ([sleeps]) =>
        TestClock.setTime(Math.min(...sleeps)).pipe(
          Effect.zipRight(pending(fiber))
        ),
    });
    return yield* Fiber.join(fiber);
  });

const tick = settled(Effect.flatMap(TriggerTicker, (ticker) => ticker.tick));

const sentFires = () =>
  batches.flatMap(({ at, envelopes }) =>
    envelopes.flatMap((envelope) => {
      const job = decodeJob(envelope.body);
      return isFire(job) ? [{ at, envelope, job }] : [];
    })
  );

const idsOf = (slots: readonly DueSlot[]) =>
  slots.map(({ id }) => id).toSorted();

const withClock = <A, E, R>(body: Effect.Effect<A, E, R>) =>
  reset.pipe(Effect.zipRight(body), Effect.provide(TestContext.TestContext));

const seedCopies = (seed: Trigger, copies: number) =>
  exec((db) =>
    db.execute(
      sql`insert into ${trigger} (id, organization_id, owner_user_id, scope, name, kind, "when", schedule, next_run_at, agent_kind, routes, prompt, enabled, enabled_at, created_at, updated_at)
        select ${seed.id}::text || '_' || n::text, organization_id, owner_user_id, scope, name, kind, "when", schedule, next_run_at, agent_kind, routes, prompt, enabled, enabled_at, created_at, updated_at
          from ${trigger}, generate_series(1, ${copies}::int) as n where id = ${seed.id}`
    )
  );

const tickOn = (store: typeof TriggerStore.Service) =>
  TriggerTicker.pipe(
    Effect.flatMap((ticker) => ticker.tick),
    Effect.provide(
      TriggerTickerLive.pipe(
        Layer.provide(Layer.succeed(TriggerStore, store)),
        Layer.provide(FakeQueue),
        Layer.provide(FakeBilling),
        Layer.provide(NoResend),
        Layer.provide(NoNativeDispatch),
        Layer.provide(NoRequeue)
      )
    ),
    Effect.withConfigProvider(BUDGET)
  );

const tickWith = (store: typeof TriggerStore.Service) => settled(tickOn(store));

const claimClock = (start: number, perClaim: Duration.Duration) => {
  let claims = 0;
  const millis = () => start + claims * Duration.toMillis(perClaim);
  const nanos = () => BigInt(millis()) * 1_000_000n;
  const clock: Clock.Clock = {
    [Clock.ClockTypeId]: Clock.ClockTypeId,
    unsafeCurrentTimeMillis: millis,
    currentTimeMillis: Effect.sync(millis),
    unsafeCurrentTimeNanos: nanos,
    currentTimeNanos: Effect.sync(nanos),
    sleep: () => Effect.void,
  };
  const claimed = Effect.sync(() => {
    claims += 1;
  });
  return { clock, claimed };
};

const bucketsOf = (ids: readonly string[]) =>
  Object.values(Arr.groupBy(ids, (id) => `${spreadSeconds(id)}`)).reduce(
    (total, group) => total + Math.ceil(group.length / CLAIM_CHUNK),
    0
  );

it.live(TickerTestLive)("trigger ticker", (it) => {
  it.effect("SC-09: two concurrent claims return disjoint ids", () =>
    withClock(
      Effect.gen(function* () {
        yield* clockAt(EIGHT_AM);
        const member = yield* owner("tick-disjoint");
        const created = yield* Effect.forEach(
          Array.from({ length: 30 }, (_, index) => `Digest ${index}`),
          (name) => create(member, name)
        );
        yield* clockAt(MONDAY_NINE);
        const [first, second] = yield* Effect.all([claim(20), claim(20)], {
          concurrency: 2,
        });
        const firstIds = idsOf(first);
        const secondIds = idsOf(second);
        expect(firstIds.filter((id) => secondIds.includes(id))).toEqual([]);
        expect([...firstIds, ...secondIds].toSorted()).toEqual(
          created.map(({ id }) => id).toSorted()
        );
      })
    )
  );

  it.effect(
    "SC-10: a claimed row comes back after two minutes, not before",
    () =>
      withClock(
        Effect.gen(function* () {
          yield* clockAt(EIGHT_AM);
          const member = yield* owner("tick-lease");
          const target = yield* create(member, "Digest");
          yield* clockAt(MONDAY_NINE);
          expect(idsOf(yield* claim())).toEqual([target.id]);
          yield* clockAt(MONDAY_NINE + minutes(2) - seconds(1));
          expect(yield* claim()).toEqual([]);
          yield* clockAt(MONDAY_NINE + minutes(2) + seconds(1));
          const [again] = yield* claim();
          expect(again?.id).toBe(target.id);
          expect(again?.slot.getTime()).toBe(MONDAY_NINE);
        })
      )
  );

  it.effect(
    "SC-11: a failed advance after a send re-sends the same deduplication id",
    () =>
      withClock(
        Effect.gen(function* () {
          yield* clockAt(EIGHT_AM);
          const member = yield* owner("tick-resend");
          const target = yield* create(member, "Digest");
          yield* clockAt(MONDAY_NINE);
          const store = yield* TriggerStore;
          const failing = tickWith({
            ...store,
            advance: () => Effect.die(new Error("database went away")),
          });
          expect(Exit.isFailure(yield* Effect.exit(failing))).toBe(true);
          yield* clockAt(MONDAY_NINE + minutes(2) + seconds(1));
          expect(yield* tick).toBe(1);
          const [first, second, ...rest] = sentFires();
          expect(rest).toEqual([]);
          expect(first?.envelope.deduplicationId).toBe(
            `${target.id}:${MONDAY_NINE}`
          );
          expect(second?.envelope).toEqual(first?.envelope);
        })
      )
  );

  it.effect("a repeated tick on an advanced slot sends nothing new", () =>
    withClock(
      Effect.gen(function* () {
        yield* clockAt(EIGHT_AM);
        const member = yield* owner("tick-repeat");
        const target = yield* create(member, "Digest");
        yield* clockAt(MONDAY_NINE);
        expect(yield* tick).toBe(1);
        expect(yield* tick).toBe(0);
        yield* clockAt(MONDAY_NINE + minutes(3));
        expect(yield* tick).toBe(0);
        const fires = sentFires();
        expect(fires.map(({ envelope }) => envelope.deduplicationId)).toEqual([
          `${target.id}:${MONDAY_NINE}`,
        ]);
        expect(fires[0]?.envelope).toMatchObject({
          groupId: target.id,
        });
        expect(fires[0]?.job).toEqual({
          _tag: "FireTrigger",
          triggerId: target.id,
          fired: { _tag: "Due", slot: new Date(MONDAY_NINE) },
        });
        expect((yield* slotOf(target)).next?.toISOString()).toBe(
          "2026-12-01T09:00:00.000Z"
        );
      })
    )
  );

  it.effect(
    "SC-12: an edit between claim and advance keeps the edit's slot",
    () =>
      withClock(
        Effect.gen(function* () {
          yield* clockAt(EIGHT_AM);
          const member = yield* owner("tick-cas");
          const target = yield* create(member, "Digest");
          yield* clockAt(MONDAY_NINE);
          const store = yield* TriggerStore;
          const [claim] = yield* store.claimDue(CLAIM_CHUNK);
          const claimed = Option.getOrThrow(Option.fromNullable(claim));
          yield* store.update(member.organizationId, target.id, {
            ...draftOf("Digest", "17:30"),
          });
          expect((yield* slotOf(target)).next?.toISOString()).toBe(
            "2026-11-30T17:30:00.000Z"
          );
          const advance = store.advance([
            {
              id: target.id,
              revision: claimed.revision,
              slot: claimed.slot,
              next: new Date("2026-12-01T09:00:00Z"),
            },
          ]);
          expect(yield* advance).toBe(0);
          yield* exec((db) =>
            db
              .update(trigger)
              .set({ nextRunAt: claimed.slot })
              .where(eq(trigger.id, target.id))
          );
          expect(yield* advance).toBe(0);
          expect((yield* slotOf(target)).next).toEqual(claimed.slot);
        })
      )
  );

  it.effect(
    "SC-13: 14 minutes late fires, 16 minutes late skips with the metric",
    () =>
      withClock(
        Effect.gen(function* () {
          yield* clockAt(EIGHT_AM);
          const member = yield* owner("tick-late");
          const onTime = yield* create(member, "Fourteen", "09:00");
          const late = yield* create(member, "Sixteen", "08:58");
          const before = (yield* Metric.value(skippedSlots)).count;
          yield* clockAt(MONDAY_NINE + minutes(14));
          expect(yield* tick).toBe(1);
          expect(sentFires().map(({ job }) => job.triggerId)).toEqual([
            onTime.id,
          ]);
          expect((yield* Metric.value(skippedSlots)).count - before).toBe(1);
          expect((yield* slotOf(late)).next?.toISOString()).toBe(
            "2026-12-01T08:58:00.000Z"
          );
        })
      )
  );

  it.effect("SC-16/SC-18: a zone change moves a future slot once", () =>
    withClock(
      Effect.gen(function* () {
        yield* clockAt(EIGHT_AM);
        const member = yield* owner("tick-zone");
        const target = yield* create(member, "Digest");
        const store = yield* TriggerStore;
        expect(yield* store.reschedule(member.userId)).toBe(0);
        yield* exec((db) =>
          db
            .update(user)
            .set({ timeZone: "America/New_York" })
            .where(eq(user.id, member.userId))
        );
        expect(yield* store.reschedule(member.userId)).toBe(1);
        expect(yield* store.reschedule(member.userId)).toBe(0);
        expect((yield* slotOf(target)).next?.toISOString()).toBe(
          "2026-11-30T14:00:00.000Z"
        );
      })
    )
  );

  it.effect(
    "SC-17/CC-08: a leased slot isn't moved by a zone change, and advance still lands",
    () =>
      withClock(
        Effect.gen(function* () {
          yield* clockAt(EIGHT_AM);
          const member = yield* owner("tick-leased-zone");
          const target = yield* create(member, "Digest");
          const store = yield* TriggerStore;
          yield* exec((db) =>
            db
              .update(user)
              .set({ timeZone: "Asia/Kathmandu" })
              .where(eq(user.id, member.userId))
          );
          yield* clockAt(MONDAY_NINE - minutes(1));
          const plan = yield* store.planReschedule(member.userId);
          expect(plan.moves.length).toBe(1);
          yield* clockAt(MONDAY_NINE);
          const [claim] = yield* store.claimDue(CLAIM_CHUNK);
          const claimed = Option.getOrThrow(Option.fromNullable(claim));
          expect(claimed.id).toBe(target.id);
          expect(yield* store.applyReschedule(plan)).toBe(0);
          expect((yield* slotOf(target)).next?.getTime()).toBe(MONDAY_NINE);
          const next = new Date("2026-12-01T03:15:00Z");
          expect(
            yield* store.advance([
              {
                id: target.id,
                revision: claimed.revision,
                slot: claimed.slot,
                next,
              },
            ])
          ).toBe(1);
          expect(yield* slotOf(target)).toEqual({ next, lease: null });
        })
      )
  );

  it.effect(
    "SC-22: the scheduler's `at` is ignored; the tick reads Clock",
    () =>
      withClock(
        Effect.gen(function* () {
          const job = decodeJob(
            JSON.stringify({ _tag: "TriggerTick", at: "2001-01-01T09:00:00Z" })
          );
          expect(job).toEqual({ _tag: "TriggerTick" });
          yield* clockAt(EIGHT_AM);
          const member = yield* owner("tick-at");
          yield* create(member, "Digest");
          expect(yield* tick).toBe(0);
          yield* clockAt(MONDAY_NINE);
          expect(yield* tick).toBe(1);
        })
      )
  );

  it.effect(
    "SC-23: a disabled trigger isn't claimed; re-enabling picks the next future slot",
    () =>
      withClock(
        Effect.gen(function* () {
          yield* clockAt(EIGHT_AM);
          const member = yield* owner("tick-disabled");
          const target = yield* create(member, "Digest");
          const store = yield* TriggerStore;
          yield* store.setEnabled(member.organizationId, target.id, false);
          yield* clockAt(MONDAY_NINE + minutes(1));
          expect(yield* claim()).toEqual([]);
          yield* store.setEnabled(member.organizationId, target.id, true);
          expect((yield* slotOf(target)).next?.toISOString()).toBe(
            "2026-12-01T09:00:00.000Z"
          );
        })
      )
  );

  it.effect(
    "TP-04/TP-05: a pause with an end is claimable after it; without one never",
    () =>
      withClock(
        Effect.gen(function* () {
          yield* clockAt(EIGHT_AM);
          const member = yield* owner("tick-paused");
          const untilMidnight = yield* create(member, "Until midnight");
          const revoked = yield* create(member, "Key revoked");
          const store = yield* TriggerStore;
          yield* store.pause(
            member.organizationId,
            untilMidnight.id,
            "daily_limit",
            new Date(MONDAY_NINE - minutes(30))
          );
          yield* store.pause(
            member.organizationId,
            revoked.id,
            "key_broken",
            null
          );
          yield* clockAt(MONDAY_NINE);
          expect(idsOf(yield* claim())).toEqual([untilMidnight.id]);
        })
      )
  );

  it.effect(
    "an unentitled org's slot advances without a FireTrigger; an entitled one fires",
    () =>
      withClock(
        Effect.gen(function* () {
          yield* clockAt(EIGHT_AM);
          const lapsed = yield* owner("tick-unentitled");
          const paying = yield* owner("tick-entitled");
          const withheld = yield* create(lapsed, "Digest");
          const fired = yield* create(paying, "Digest");
          unentitled.add(lapsed.organizationId);
          yield* clockAt(MONDAY_NINE);
          expect(yield* tick).toBe(1);
          expect(sentFires().map(({ job }) => job.triggerId)).toEqual([
            fired.id,
          ]);
          expect((yield* slotOf(withheld)).next?.toISOString()).toBe(
            "2026-12-01T09:00:00.000Z"
          );
          yield* clockAt(MONDAY_NINE + minutes(3));
          expect(yield* tick).toBe(0);
          expect(sentFires().length).toBe(1);
        })
      )
  );

  it.effect(
    "user grants isolate owners and share checks across their due slots",
    () =>
      withClock(
        Effect.gen(function* () {
          yield* clockAt(EIGHT_AM);
          const alice = yield* owner("tick-user-grant");
          const bob = yield* seedMember(alice.organizationId, "tick-user-bob");
          const allowed = yield* create(alice, "Alice digest");
          const alsoAllowed = yield* create(alice, "Alice summary");
          const denied = yield* create(bob, "Bob digest");
          unentitled.add(alice.organizationId);
          entitledUsers.set(alice.organizationId, alice.userId);
          yield* clockAt(MONDAY_NINE);
          expect(yield* tick).toBe(2);
          expect(
            sentFires()
              .map(({ job }) => job.triggerId)
              .toSorted()
          ).toEqual([allowed.id, alsoAllowed.id].toSorted());
          expect((yield* slotOf(denied)).next?.toISOString()).toBe(
            "2026-12-01T09:00:00.000Z"
          );
          expect(entitlementChecks).toHaveLength(3);
          expect(entitlementChecks).toContainEqual({
            id: alice.organizationId,
            entityId: alice.userId,
          });
          expect(entitlementChecks).toContainEqual({
            id: alice.organizationId,
            entityId: bob.userId,
          });
        })
      )
  );

  it.effect(
    "an unreadable schedule is unscheduled once, not leased forever",
    () =>
      withClock(
        Effect.gen(function* () {
          yield* clockAt(EIGHT_AM);
          const member = yield* owner("tick-unreadable");
          const target = yield* create(member, "Digest");
          yield* exec((db) =>
            db
              .update(trigger)
              .set({ schedule: { _tag: "Schedule", days: "never" } })
              .where(eq(trigger.id, target.id))
          );
          yield* clockAt(MONDAY_NINE);
          expect(yield* tick).toBe(0);
          expect(yield* slotOf(target)).toEqual({ next: null, lease: null });
          yield* clockAt(MONDAY_NINE + minutes(3));
          expect(yield* claim()).toEqual([]);
          expect(sentFires()).toEqual([]);
        })
      )
  );

  it.effect("a failed send advances nothing, so the slot stays due", () =>
    withClock(
      Effect.gen(function* () {
        yield* clockAt(EIGHT_AM);
        const member = yield* owner("tick-send-fails");
        const target = yield* create(member, "Digest");
        yield* clockAt(MONDAY_NINE);
        queue.failing = true;
        expect(yield* tick).toBe(0);
        expect((yield* slotOf(target)).next?.getTime()).toBe(MONDAY_NINE);
        queue.failing = false;
        yield* clockAt(MONDAY_NINE + minutes(2) + seconds(1));
        expect(yield* tick).toBe(1);
      })
    )
  );

  it.effect(
    "SC-15: each fire is sent at its slot plus its spread, keeping the slot dedup id",
    () =>
      withClock(
        Effect.gen(function* () {
          yield* clockAt(EIGHT_AM);
          const member = yield* owner("tick-spread");
          const created = yield* Effect.forEach(
            Array.from({ length: 12 }, (_, index) => `Digest ${index}`),
            (name) => create(member, name)
          );
          yield* clockAt(MONDAY_NINE);
          expect(yield* tick).toBe(created.length);
          const fires = sentFires();
          expect(fires.length).toBe(created.length);
          for (const { at, envelope, job } of fires) {
            expect(at).toBe(sendAt(job.triggerId, SLOT));
            expect(at - MONDAY_NINE).toBe(
              seconds(spreadSeconds(job.triggerId))
            );
            expect(envelope.deduplicationId).toBe(
              `${job.triggerId}:${MONDAY_NINE}`
            );
            expect(envelope.delaySeconds).toBeUndefined();
          }
          const times = fires.map(({ at }) => at);
          expect(times).toEqual(times.toSorted((left, right) => left - right));
          expect(new Set(times).size).toBeGreaterThan(1);
        })
      )
  );

  it.effect(
    "a claim leases at most its limit even when Postgres re-runs the due query per row",
    () =>
      withClock(
        Effect.gen(function* () {
          yield* clockAt(EIGHT_AM);
          const member = yield* owner("tick-rescan");
          yield* seedCopies(yield* create(member, "Digest 0"), 4999);
          yield* exec((db) => db.execute(sql`analyze ${trigger}`));
          yield* clockAt(MONDAY_NINE);
          const sizes = yield* Effect.forEach(Arr.range(1, 5), () =>
            Effect.map(claim(), (claimed) => claimed.length)
          ).pipe(Effect.provide(RescanningStore));
          const [leased] = yield* exec((db) =>
            db
              .select({ count: sql<number>`count(*)::int` })
              .from(trigger)
              .where(sql`${trigger.leaseUntil} is not null`)
          );
          expect(sizes).toEqual([100, 100, 100, 100, 100]);
          expect(leased?.count).toBe(500);
        })
      )
  );

  it.effect(
    "SC-14: 5,000 rows due at 9:00 drain in 50 chunks, each fired once",
    () =>
      withClock(
        Effect.gen(function* () {
          yield* clockAt(EIGHT_AM);
          const member = yield* owner("tick-load");
          yield* seedCopies(yield* create(member, "Digest 0"), 4999);
          const store = yield* TriggerStore;
          const counts = { claims: 0, advances: 0 };
          const countedTick = tickWith({
            ...store,
            claimDue: (limit) =>
              Effect.sync(() => {
                counts.claims += 1;
              }).pipe(Effect.zipRight(store.claimDue(limit))),
            advance: (slots) =>
              Effect.sync(() => {
                counts.advances += 1;
              }).pipe(Effect.zipRight(store.advance(slots))),
          });
          yield* clockAt(MONDAY_NINE);
          const started = performance.now();
          const sent = yield* countedTick;
          const elapsed = performance.now() - started;
          const fires = sentFires();
          const ids = new Set(fires.map(({ job }) => job.triggerId));
          const sqsCalls = batches.reduce(
            (total, { envelopes }) => total + Math.ceil(envelopes.length / 10),
            0
          );
          yield* Effect.logInfo("SC-14 drain").pipe(
            Effect.annotateLogs({
              rows: sent,
              claims: counts.claims,
              advances: counts.advances,
              sendBatchCalls: batches.length,
              sqsCalls,
              elapsedMs: Math.round(elapsed),
            })
          );
          expect(sent).toBe(5000);
          expect(ids.size).toBe(5000);
          expect(fires.length).toBe(5000);
          const buckets = bucketsOf([...ids]);
          expect(counts.claims).toBe(51);
          expect(counts.advances).toBe(buckets);
          expect(batches.length).toBe(buckets);
          expect(sqsCalls).toBeLessThanOrEqual(500 + buckets);
          expect(
            fires.every(({ at, job }) => at === sendAt(job.triggerId, SLOT))
          ).toBe(true);
          expect(elapsed).toBeLessThan(Duration.toMillis(Duration.seconds(20)));
        })
      )
  );

  it.effect(
    "SC-14: leftovers past the tick budget skip once 15 minutes pass",
    () =>
      withClock(
        Effect.gen(function* () {
          yield* clockAt(EIGHT_AM);
          const member = yield* owner("tick-budget");
          yield* seedCopies(yield* create(member, "Digest 0"), 4999);
          const store = yield* TriggerStore;
          const { clock, claimed } = claimClock(
            MONDAY_NINE,
            Duration.seconds(1)
          );
          const slowTick = tickOn({
            ...store,
            claimDue: (limit) =>
              store.claimDue(limit).pipe(Effect.zipLeft(claimed)),
          }).pipe(Effect.withClock(clock));
          yield* clockAt(MONDAY_NINE);
          expect(yield* slowTick).toBe(2000);
          const skippedBefore = (yield* Metric.value(skippedSlots)).count;
          yield* clockAt(MONDAY_NINE + minutes(16));
          expect(yield* tick).toBe(0);
          expect(
            (yield* Metric.value(skippedSlots)).count - skippedBefore
          ).toBe(3000);
          const [left] = yield* exec((db) =>
            db
              .select({ due: sql<number>`count(*)::int` })
              .from(trigger)
              .where(
                sql`${trigger.kind} = 'schedule' and ${trigger.nextRunAt} <= ${new Date(MONDAY_NINE + minutes(16)).toISOString()}::timestamptz`
              )
          );
          expect(left?.due).toBe(0);
          expect(
            new Set(sentFires().map(({ job }) => job.triggerId)).size
          ).toBe(2000);
        })
      )
  );
});
