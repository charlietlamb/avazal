import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { sql } from "drizzle-orm";
import { Effect, Exit, Fiber, Layer } from "effect";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { IntakeLimitsLive } from "../../src/intake/intake-limits";
import {
  LinkJobHandler,
  NoJudgeLive,
} from "../../src/links/jobs/link-job-handler";
import { LinkJobs } from "../../src/links/jobs/link-jobs";
import {
  claimJobs,
  markDirty,
} from "../../src/links/jobs/store/job-repository";
import { LinkJobsLive } from "../../src/links/jobs/store/link-jobs-live";
import {
  LinkModelLive,
  linkModelLayer,
} from "../../src/links/model/link-model-live";
import { OrganizationId } from "../../src/schema/ids";
import { EventStoreLive } from "../../src/store/event-store-live";
import { DeadLetters, DeadLettersLive } from "../../src/sweeper/dead-letters";
import { wake } from "../../src/sweeper/sweep-queue";
import { makeSweepStore } from "../../src/sweeper/sweep-store";
import { live, note } from "../support/notes";
import {
  append,
  execute,
  rows,
  seedSource,
  setSourceEnabled,
  withStore,
} from "../support/test-store";

const jobsLayer = withStore(
  Layer.merge(
    EventStoreLive,
    LinkJobsLive.pipe(
      Layer.provide(
        Layer.mergeAll(NoJudgeLive, LinkModelLive, IntakeLimitsLive)
      )
    )
  )
);

interface JobRow {
  readonly attempts: number;
  readonly due_at: Date;
  readonly reason: string | null;
  readonly root: string;
  readonly state: string;
}

const jobsOf = (org: string) =>
  rows<JobRow>(sql`
    select root, state, reason, attempts, due_at from ledger.link_jobs
    where org_id = ${org} order by root`);

const dirty = (org: string, subjects: readonly string[]) =>
  Effect.flatMap(LinkJobs, (jobs) =>
    jobs.markDirty(OrganizationId.make(org), subjects)
  ).pipe(Effect.orDie);

const makeDue = (org: string) =>
  execute(
    sql`update ledger.link_jobs set due_at = now() - interval '1 second' where org_id = ${org}`
  );

const runOnce = Effect.flatMap(LinkJobs, (jobs) => jobs.runOnce).pipe(
  Effect.orDie
);

const SOURCE = "src_jobs";
const HIDDEN = "src_jobs_hidden";
const FAILING = "linear:ENG-FAIL";
const MAX_ATTEMPTS = 5;

const failingOn = (root: string) =>
  Layer.succeed(
    LinkJobHandler,
    LinkJobHandler.of({
      handle: (job) =>
        job.root === root
          ? Effect.die("handler crashed")
          : Effect.succeed({ _tag: "skipped", reason: "no_judge" } as const),
    })
  );

const runWith = (handler: Layer.Layer<LinkJobHandler>) =>
  Effect.flatMap(LinkJobs, (jobs) => jobs.runOnce).pipe(
    Effect.provide(
      LinkJobsLive.pipe(
        Layer.provide(Layer.mergeAll(handler, LinkModelLive, IntakeLimitsLive))
      )
    ),
    Effect.orDie
  );

const expireLeases = (org: string) =>
  execute(
    sql`update ledger.link_jobs set lease_until = now() - interval '1 second' where org_id = ${org} and state = 'leased'`
  );

const eraseSource = (org: string) =>
  execute(sql`
    insert into ledger.erasures (org_id, scope, key, generation, source_id, erased_at)
    values (${org}, 'source', ${HIDDEN}, 1, ${HIDDEN}, now())`);

const post = (
  org: string,
  subject: string,
  parent?: string,
  source = SOURCE
) =>
  append(
    org,
    live(source, [
      note(subject, {
        subject,
        refs: parent ? [{ to: parent, rel: "replies_to" }] : [],
      }),
    ])
  );

const staleReply = (org: string) =>
  Effect.gen(function* () {
    yield* seedSource(org, SOURCE);
    yield* seedSource(org, HIDDEN);
    yield* post(org, "slack:C1/1.000");
    yield* post(org, "slack:C1/2.000");
    yield* post(org, "slack:C1/3.000", "slack:C1/2.000", HIDDEN);
    yield* post(org, "slack:C1/3.000", "slack:C1/1.000");
  });

const thread = (org: string) =>
  Effect.gen(function* () {
    yield* seedSource(org, SOURCE);
    yield* post(org, "slack:C1/1.000");
    yield* post(org, "slack:C1/2.000", "slack:C1/1.000");
  });

const rootsOf = (org: string) =>
  Effect.map(jobsOf(org), (found) => found.map(({ root }) => root));

it.live(jobsLayer)("link jobs", (test) => {
  test.effect("a reply marks its root, and each mark moves due_at later", () =>
    Effect.gen(function* () {
      const org = "org_jobs_debounce";
      yield* thread(org);
      yield* dirty(org, ["slack:C1/1.000"]);
      const [first] = yield* jobsOf(org);
      yield* Effect.sleep("20 millis");
      yield* dirty(org, ["slack:C1/2.000", "slack:C1/1.000"]);
      const after = yield* jobsOf(org);
      expect(after.map(({ root, state }) => [root, state])).toEqual([
        ["slack:C1/1.000", "pending"],
      ]);
      expect(new Date(after[0]?.due_at ?? 0).getTime()).toBeGreaterThan(
        new Date(first?.due_at ?? 0).getTime()
      );
      expect(new Date(first?.due_at ?? 0).getTime()).toBeGreaterThan(
        Date.now() + 60_000
      );
    })
  );

  test.effect(
    "a job waits for its quiet period, then settles without a judge",
    () =>
      Effect.gen(function* () {
        const org = "org_jobs_settle";
        yield* dirty(org, ["github:acme/app/pull/1"]);
        expect(yield* runOnce).toBe(0);
        yield* makeDue(org);
        expect(yield* runOnce).toBeGreaterThanOrEqual(1);
        expect(yield* jobsOf(org)).toMatchObject([
          { state: "skipped", reason: "no_judge", attempts: 1 },
        ]);
      })
  );

  test.effect("a root marked again while leased runs again", () =>
    Effect.gen(function* () {
      const org = "org_jobs_redirty";
      yield* dirty(org, ["linear:ENG-1"]);
      yield* makeDue(org);
      const db = yield* LedgerDatabase;
      const now = new Date();
      const taken = yield* Effect.promise(() =>
        claimJobs(db, 100, {
          now,
          until: new Date(now.getTime() + 60_000),
          token: "stale",
          maxAttempts: 5,
        })
      );
      expect(taken.filter((job) => job.orgId === org)).toHaveLength(1);
      yield* dirty(org, ["linear:ENG-1"]);
      expect(yield* jobsOf(org)).toMatchObject([
        { state: "pending", attempts: 0 },
      ]);
    })
  );

  test.effect("an expired lease is claimed again", () =>
    Effect.gen(function* () {
      const org = "org_jobs_expired";
      yield* execute(sql`
        insert into ledger.link_jobs (org_id, root, linker_version, due_at, state, attempts, lease_until, lease_token)
        values (${org}, 'linear:ENG-2', 'v1', now() - interval '5 minutes', 'leased', 1, now() - interval '1 minute', 'gone')`);
      yield* runOnce;
      expect(yield* jobsOf(org)).toMatchObject([
        { state: "skipped", reason: "no_judge", attempts: 2 },
      ]);
    })
  );

  test.effect("the same root in two orgs gets two jobs", () =>
    Effect.gen(function* () {
      yield* dirty("org_jobs_a", ["linear:ENG-3"]);
      yield* dirty("org_jobs_b", ["linear:ENG-3"]);
      yield* makeDue("org_jobs_a");
      yield* runOnce;
      expect(yield* jobsOf("org_jobs_a")).toMatchObject([{ state: "skipped" }]);
      expect(yield* jobsOf("org_jobs_b")).toMatchObject([{ state: "pending" }]);
    })
  );

  test.effect("a root is found only through edges reads would show", () =>
    Effect.gen(function* () {
      for (const [org, hide] of [
        [
          "org_jobs_disabled_edge",
          setSourceEnabled("org_jobs_disabled_edge", HIDDEN, false),
        ],
        ["org_jobs_erased_edge", eraseSource("org_jobs_erased_edge")],
      ] as const) {
        yield* staleReply(org);
        yield* hide;
        yield* dirty(org, ["slack:C1/3.000", "slack:C1/1.000"]);
        expect(yield* rootsOf(org)).toEqual([
          "slack:C1/1.000",
        ]);
      }
    })
  );

  test.effect("a reply to a reply marks the top of its thread", () =>
    Effect.gen(function* () {
      const org = "org_jobs_chain";
      yield* thread(org);
      yield* post(org, "slack:C1/3.000", "slack:C1/2.000");
      yield* dirty(org, ["slack:C1/3.000", "slack:C1/2.000"]);
      expect(yield* rootsOf(org)).toEqual(["slack:C1/1.000"]);
    })
  );

  test.effect("a thread of any depth has one root", () =>
    Effect.gen(function* () {
      const org = "org_jobs_deep";
      const subjects = Array.from(
        { length: 11 },
        (_, n) => `slack:C2/${String(n + 1).padStart(2, "0")}.000`
      );
      yield* seedSource(org, SOURCE);
      for (const [n, subject] of subjects.entries()) {
        yield* post(org, subject, subjects[n - 1]);
      }
      yield* dirty(org, [subjects[10] ?? "", subjects[5] ?? ""]);
      expect(yield* rootsOf(org)).toEqual([subjects[0]]);
    })
  );

  test.effect("a reply cycle has one root, whichever member is marked", () =>
    Effect.gen(function* () {
      const org = "org_jobs_cycle";
      yield* seedSource(org, SOURCE);
      yield* post(org, "slack:C3/1.000", "slack:C3/2.000");
      yield* post(org, "slack:C3/2.000", "slack:C3/1.000");
      yield* post(org, "slack:C3/3.000", "slack:C3/2.000");
      yield* dirty(org, ["slack:C3/2.000"]);
      yield* dirty(org, ["slack:C3/3.000", "slack:C3/1.000"]);
      expect(yield* rootsOf(org)).toEqual(["slack:C3/1.000"]);
    })
  );

  test.effect("a root is never a subject with no visible event", () =>
    Effect.gen(function* () {
      const org = "org_jobs_hidden_parent";
      yield* seedSource(org, SOURCE);
      yield* seedSource(org, HIDDEN);
      yield* post(org, "slack:C4/1.000", undefined, HIDDEN);
      yield* post(org, "slack:C4/2.000", "slack:C4/1.000");
      yield* setSourceEnabled(org, HIDDEN, false);
      yield* dirty(org, ["slack:C4/2.000"]);
      expect(yield* rootsOf(org)).toEqual(["slack:C4/2.000"]);
    })
  );

  test.effect("overlapping marks running at once all land", () =>
    Effect.gen(function* () {
      const org = "org_jobs_concurrent";
      const db = yield* LedgerDatabase;
      const roots = Array.from(
        { length: 40 },
        (_, n) => `linear:ENG-${100 + n}`
      );
      const mark = (subjects: readonly string[]) =>
        Effect.promise(() =>
          markDirty(db, org, "v1", subjects, new Date(Date.now() + 60_000))
        );
      for (let round = 0; round < 20; round += 1) {
        yield* Effect.all([mark(roots), mark(roots.toReversed())], {
          concurrency: "unbounded",
        });
      }
      expect(yield* rootsOf(org)).toHaveLength(roots.length);
    })
  );

  test.effect("a mark applied late never pulls due_at earlier", () =>
    Effect.gen(function* () {
      const org = "org_jobs_order";
      const db = yield* LedgerDatabase;
      const at = Date.now() + 120_000;
      for (const due of [at + 500, at]) {
        yield* Effect.promise(() =>
          markDirty(db, org, "v1", ["linear:ENG-5"], new Date(due))
        );
      }
      const [job] = yield* jobsOf(org);
      expect(new Date(job?.due_at ?? 0).getTime()).toBe(at + 500);
    })
  );

  test.effect("one failing job spends no attempt of the others", () =>
    Effect.gen(function* () {
      const org = "org_jobs_isolated";
      yield* dirty(org, ["linear:ENG-6", FAILING, "linear:ENG-7"]);
      yield* makeDue(org);
      yield* runWith(failingOn(FAILING));
      expect(yield* jobsOf(org)).toMatchObject([
        { root: "linear:ENG-6", state: "skipped", attempts: 1 },
        { root: "linear:ENG-7", state: "skipped", attempts: 1 },
        { root: FAILING, state: "leased", attempts: 1 },
      ]);
    })
  );

  test.effect(
    "a job that keeps failing is dead-lettered by the sweeper and can be requeued",
    () =>
      Effect.gen(function* () {
        const org = "org_jobs_dead";
        const db = yield* LedgerDatabase;
        yield* dirty(org, [FAILING]);
        for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
          yield* makeDue(org);
          yield* expireLeases(org);
          yield* runWith(failingOn(FAILING));
        }
        yield* expireLeases(org);
        expect(yield* runOnce).toBeGreaterThanOrEqual(0);
        yield* makeSweepStore(db, "link_jobs", MAX_ATTEMPTS).unqueued(
          { from: new Date(0), to: new Date() },
          100,
          { token: "sweep", until: new Date() }
        );
        expect(yield* jobsOf(org)).toMatchObject([
          { state: "failed", attempts: MAX_ATTEMPTS },
        ]);
        const replayed = yield* Effect.flatMap(DeadLetters, (dead) =>
          dead.replay("link_jobs", OrganizationId.make(org))
        ).pipe(
          Effect.provide(DeadLettersLive.pipe(Layer.provide(IntakeLimitsLive))),
          Effect.orDie
        );
        expect(replayed).toBe(1);
        yield* makeDue(org);
        yield* runOnce;
        expect(yield* jobsOf(org)).toMatchObject([
          { state: "skipped", reason: "no_judge", attempts: 1 },
        ]);
      })
  );

  test.effect(
    "a link model that fails to load stops the workers from starting",
    () =>
      Effect.gen(function* () {
        const built = yield* Effect.exit(
          Effect.scoped(
            Layer.build(
              LinkJobsLive.pipe(
                Layer.provide(
                  Layer.mergeAll(
                    NoJudgeLive,
                    linkModelLayer({}, []),
                    IntakeLimitsLive
                  )
                )
              )
            )
          )
        );
        expect(Exit.isFailure(built)).toBe(true);
      })
  );

  test.effect("the worker wakes on the sweeper's notification", () =>
    Effect.gen(function* () {
      const org = "org_jobs_listener";
      const jobs = yield* LinkJobs;
      const running = yield* Effect.fork(jobs.run);
      yield* dirty(org, ["linear:ENG-4"]);
      yield* makeDue(org);
      const db = yield* LedgerDatabase;
      yield* Effect.orDie(
        wake(db, [{ orgId: OrganizationId.make(org), table: "link_jobs" }])
      );
      yield* eventually(jobsOf(org), (found) => found[0]?.state === "skipped");
      yield* Fiber.interrupt(running);
    })
  );
});
