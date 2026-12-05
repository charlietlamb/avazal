import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Exit, Layer, TestClock, TestContext } from "effect";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { Door } from "../../src/intake/door";
import { MapJob, MapJobLive } from "../../src/intake/map-job";
import { IntakeStore } from "../../src/intake/store/intake-store";
import { OrganizationId } from "../../src/schema/ids";
import { DeadLetters } from "../../src/sweeper/dead-letters";
import { makeSweepStore } from "../../src/sweeper/sweep-store";
import { Sweeper } from "../../src/sweeper/sweeper";
import { genericSource, intakeLayer, signed } from "../support/test-intake";
import { execute, rows } from "../support/test-store";

const RUN = Date.now().toString(36);
const MAX_ATTEMPTS = 5;

const mapping = {
  version: "v1",
  each: "$.items",
  slot: "$.id",
  type: "deploy.finished",
  subject: "service:{$root.service}",
  title: "Deployed {$.sha}",
  data: "$",
};

const body = { service: "api", items: [{ id: "d1", sha: "abc" }] };

const crashing = (crash: Partial<typeof IntakeStore.Service>) =>
  Layer.effect(
    IntakeStore,
    Effect.map(IntakeStore, (store) => IntakeStore.of({ ...store, ...crash }))
  );

const runWith = (crash: Partial<typeof IntakeStore.Service>) =>
  Effect.flatMap(MapJob, (job) => job.runOnce).pipe(
    Effect.provide(MapJobLive.pipe(Layer.provide(crashing(crash)))),
    Effect.exit
  );

const drain = Effect.flatMap(MapJob, (job) => job.runOnce);
const sweep = Effect.flatMap(Sweeper, (sweeper) => sweeper.sweep);

const setup = (name: string, keyed = true) =>
  Effect.gen(function* () {
    yield* TestClock.setTime(Date.now());
    const org = OrganizationId.make(`org_sweep_${name}_${RUN}`);
    const source = yield* genericSource(org, {
      mapping: keyed ? { ...mapping, eventKey: "deploy:{$.id}" } : mapping,
    });
    const now = yield* TestClock.currentTimeMillis;
    const door = yield* Door;
    yield* door.receive(source, signed(body, `msg_${name}`, now));
    return org;
  });

const counts = (org: string) =>
  rows<{
    state: string;
    attempts: number;
    events: number;
    backing: number;
    matches: number;
  }>(sql`
    select d.state, d.attempts,
      (select count(*)::int from ledger.events where org_id = ${org}) as events,
      (select count(*)::int from ledger.version_backing where org_id = ${org}) as backing,
      (select count(*)::int from ledger.match_queue where org_id = ${org}) as matches
    from ledger.deliveries d where d.org_id = ${org}`);

const finishedOnce = (org: string, attempts: number) =>
  Effect.gen(function* () {
    expect(yield* sweep).toBeGreaterThan(0);
    expect(yield* drain).toBe(1);
    expect(yield* counts(org)).toEqual([
      { state: "done", attempts, events: 1, backing: 1, matches: 1 },
    ]);
    yield* lapse;
    expect(yield* sweep).toBe(1);
    yield* execute(
      sql`update ledger.match_queue set state = 'done' where org_id = ${org}`
    );
    expect(yield* sweep).toBe(0);
    expect(yield* drain).toBe(0);
  });

const lapse = TestClock.adjust("10 minutes");

it.live(intakeLayer)("sweeper", (test) => {
  test.effect("a delivery whose wake was lost is swept and finished once", () =>
    Effect.gen(function* () {
      const org = yield* setup("lost_wake");
      yield* lapse;
      yield* finishedOnce(org, 1);
    }).pipe(Effect.provide(TestContext.TestContext))
  );

  test.effect(
    "a worker killed between wake and append leaves a lease the sweeper reopens",
    () =>
      Effect.gen(function* () {
        const org = yield* setup("pre_append");
        const store = yield* IntakeStore;
        expect((yield* store.claim(25)).length).toBe(1);
        expect(yield* sweep).toBe(0);
        yield* lapse;
        yield* finishedOnce(org, 2);
      }).pipe(Effect.provide(TestContext.TestContext))
  );

  test.effect(
    "a failed match handoff rolls back the event, outputs and settlement",
    () =>
      Effect.gen(function* () {
        const org = yield* setup("handoff");
        yield* execute(
          sql.raw(
            `alter table ledger.match_queue add constraint reject_test_handoff check (org_id <> '${org}')`
          )
        );
        const exit = yield* drain.pipe(
          Effect.exit,
          Effect.ensuring(
            execute(
              sql`alter table ledger.match_queue drop constraint reject_test_handoff`
            )
          )
        );
        expect(Exit.isFailure(exit)).toBe(true);
        expect(yield* counts(org)).toEqual([
          { state: "leased", attempts: 1, events: 0, backing: 0, matches: 0 },
        ]);
        expect(
          yield* rows(
            sql`select slot from ledger.delivery_events where org_id = ${org}`
          )
        ).toEqual([]);
        yield* lapse;
        yield* finishedOnce(org, 2);
      }).pipe(Effect.provide(TestContext.TestContext))
  );

  test.effect(
    "a worker whose lease is replaced during mapping cannot write or settle",
    () =>
      Effect.gen(function* () {
        const org = yield* setup("lost_lease", false);
        const db = yield* LedgerDatabase;
        const store = yield* IntakeStore;
        const exit = yield* runWith({
          slots: (orgId, deliveryId) =>
            execute(
              sql`update ledger.deliveries set lease_token = 'new-owner' where org_id = ${orgId} and id = ${deliveryId}`
            ).pipe(
              Effect.provideService(LedgerDatabase, db),
              Effect.andThen(store.slots(orgId, deliveryId))
            ),
        });
        expect(Exit.isSuccess(exit)).toBe(true);
        expect(yield* counts(org)).toEqual([
          { state: "leased", attempts: 1, events: 0, backing: 0, matches: 0 },
        ]);
        expect(
          yield* rows(
            sql`select lease_token from ledger.deliveries where org_id = ${org}`
          )
        ).toEqual([{ lease_token: "new-owner" }]);
        yield* lapse;
        yield* finishedOnce(org, 2);
      }).pipe(Effect.provide(TestContext.TestContext))
  );

  test.effect(
    "a delivery from a generation superseded during mapping cannot write",
    () =>
      Effect.gen(function* () {
        const org = yield* setup("generation", false);
        const db = yield* LedgerDatabase;
        const store = yield* IntakeStore;
        const exit = yield* runWith({
          slots: (orgId, deliveryId) =>
            execute(
              sql`update ledger.sources set generation = generation + 1 where org_id = ${orgId}`
            ).pipe(
              Effect.provideService(LedgerDatabase, db),
              Effect.andThen(store.slots(orgId, deliveryId))
            ),
        });
        expect(Exit.isSuccess(exit)).toBe(true);
        expect(yield* counts(org)).toEqual([
          { state: "done", attempts: 1, events: 0, backing: 0, matches: 0 },
        ]);
        expect(
          yield* rows(
            sql`select reason from ledger.deliveries where org_id = ${org}`
          )
        ).toEqual([{ reason: "stale_generation" }]);
      }).pipe(Effect.provide(TestContext.TestContext))
  );

  test.effect(
    "a delivery that exhausts its attempts is dead-lettered and replays to done",
    () =>
      Effect.gen(function* () {
        const org = yield* setup("dead");
        const store = yield* IntakeStore;
        for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
          expect((yield* store.claim(25)).length).toBe(1);
          yield* lapse;
        }
        expect(yield* sweep).toBe(0);
        expect(yield* counts(org)).toEqual([
          {
            state: "failed",
            attempts: MAX_ATTEMPTS,
            events: 0,
            backing: 0,
            matches: 0,
          },
        ]);
        expect(yield* drain).toBe(0);
        const deadLetters = yield* DeadLetters;
        expect(yield* deadLetters.replay("deliveries", org)).toBe(1);
        expect(yield* deadLetters.replay("deliveries", org)).toBe(0);
        expect(yield* drain).toBe(1);
        expect(yield* counts(org)).toEqual([
          { state: "done", attempts: 1, events: 1, backing: 1, matches: 1 },
        ]);
      }).pipe(Effect.provide(TestContext.TestContext))
  );

  test.effect("dead link jobs and match rows replay as pending", () =>
    Effect.gen(function* () {
      const org = OrganizationId.make(`org_sweep_other_${RUN}`);
      yield* TestClock.setTime(Date.now());
      const now = new Date(yield* TestClock.currentTimeMillis);
      yield* rows(sql`
        insert into ledger.match_queue (org_id, event_id, due_at, state, attempts, lease_until)
        values (${org}, 'evt_a', ${new Date(now.getTime() - 600_000)}, 'leased', ${MAX_ATTEMPTS}, ${new Date(now.getTime() - 300_000)})`);
      yield* rows(sql`
        insert into ledger.link_jobs (org_id, root, linker_version, due_at, state, attempts)
        values (${org}, 'root_a', 'v1', ${new Date(now.getTime() - 600_000)}, 'failed', ${MAX_ATTEMPTS})`);
      expect(yield* sweep).toBe(0);
      const deadLetters = yield* DeadLetters;
      expect(yield* deadLetters.replay("match_queue", org)).toBe(1);
      expect(yield* deadLetters.replay("link_jobs", org)).toBe(1);
      expect(yield* sweep).toBe(2);
    }).pipe(Effect.provide(TestContext.TestContext))
  );
});

const THREE_DAYS = "3 days";

const ageDelivery = (org: string) =>
  execute(sql`
    update ledger.deliveries set received_at = received_at - ${THREE_DAYS}::interval
    where org_id = ${org}`);

const stateOf = (org: string) =>
  rows<{ state: string; reason: string | null; attempts: number }>(sql`
    select state, reason, attempts from ledger.deliveries where org_id = ${org}`);

it.live(intakeLayer)("sweeper aging and failures", (test) => {
  test.effect("a pending delivery older than a day is still woken", () =>
    Effect.gen(function* () {
      const org = yield* setup("old_pending");
      yield* ageDelivery(org);
      yield* lapse;
      expect(yield* sweep).toBeGreaterThan(0);
      expect(yield* drain).toBe(1);
      expect((yield* stateOf(org))[0]?.state).toBe("done");
    }).pipe(Effect.provide(TestContext.TestContext))
  );

  test.effect(
    "a lapsed lease older than a day with attempts left is woken",
    () =>
      Effect.gen(function* () {
        const org = yield* setup("old_lapsed");
        const store = yield* IntakeStore;
        expect((yield* store.claim(25)).length).toBe(1);
        yield* ageDelivery(org);
        yield* lapse;
        expect(yield* sweep).toBeGreaterThan(0);
        expect(yield* drain).toBe(1);
      }).pipe(Effect.provide(TestContext.TestContext))
  );

  test.effect(
    "a database failure fails the sweep instead of an empty pass",
    () =>
      Effect.gen(function* () {
        const broken = makeSweepStore(
          { execute: () => Promise.reject(new Error("db down")) } as never,
          "deliveries",
          MAX_ATTEMPTS
        );
        const lease = { token: "t", until: new Date() };
        const window = { from: new Date(0), to: new Date() };
        const exit = yield* Effect.exit(broken.unqueued(window, 10, lease));
        expect(Exit.isFailure(exit)).toBe(true);
      }).pipe(Effect.provide(TestContext.TestContext))
  );

  test.effect(
    "only attempt-exhausted deliveries replay, per organization",
    () =>
      Effect.gen(function* () {
        const org = yield* setup("reasons");
        const other = yield* setup("reasons_other");
        const store = yield* IntakeStore;
        for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
          expect((yield* store.claim(25)).length).toBeGreaterThanOrEqual(2);
          yield* lapse;
        }
        yield* sweep;
        expect(yield* stateOf(org)).toEqual([
          { state: "failed", reason: "attempts", attempts: MAX_ATTEMPTS },
        ]);
        const deadLetters = yield* DeadLetters;
        expect(yield* deadLetters.replay("deliveries", org)).toBe(1);
        expect(yield* stateOf(org)).toEqual([
          { state: "pending", reason: null, attempts: 0 },
        ]);
        expect((yield* stateOf(other))[0]?.state).toBe("failed");
        yield* execute(sql`
        update ledger.deliveries set reason = 'invalid_json' where org_id = ${other}`);
        expect(yield* deadLetters.replay("deliveries", other)).toBe(0);
        expect((yield* stateOf(other))[0]?.reason).toBe("invalid_json");
      }).pipe(Effect.provide(TestContext.TestContext))
  );
});
