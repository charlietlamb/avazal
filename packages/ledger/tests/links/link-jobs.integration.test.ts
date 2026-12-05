import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { sql } from "drizzle-orm";
import { Effect, Fiber, Layer } from "effect";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { IntakeLimitsLive } from "../../src/intake/intake-limits";
import { NoJudgeLive } from "../../src/links/jobs/link-job-handler";
import { LinkJobs } from "../../src/links/jobs/link-jobs";
import { claimJobs } from "../../src/links/jobs/store/job-repository";
import { LinkJobsLive } from "../../src/links/jobs/store/link-jobs-live";
import { LinkModelLive } from "../../src/links/model/link-model-live";
import { OrganizationId } from "../../src/schema/ids";
import { EventStoreLive } from "../../src/store/event-store-live";
import { wake } from "../../src/sweeper/sweep-queue";
import { live, note } from "../support/notes";
import {
  append,
  execute,
  rows,
  seedSource,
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

const thread = (org: string) =>
  Effect.gen(function* () {
    yield* seedSource(org, "src_jobs");
    yield* append(
      org,
      live("src_jobs", [note("root", { subject: "slack:C1/1.000" })])
    );
    yield* append(
      org,
      live("src_jobs", [
        note("reply", {
          subject: "slack:C1/2.000",
          refs: [{ to: "slack:C1/1.000", rel: "replies_to" }],
        }),
      ])
    );
  });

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
