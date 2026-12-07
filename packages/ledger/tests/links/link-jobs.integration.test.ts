import { expect, expectTypeOf } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { sql } from "drizzle-orm";
import { Effect, Exit, Fiber, Layer, Runtime } from "effect";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { IntakeLimitsLive } from "../../src/intake/intake-limits";
import {
  LinkJobHandler,
  NoJudgeLive,
} from "../../src/links/jobs/link-job-handler";
import { LinkJobs } from "../../src/links/jobs/link-jobs";
import { claimJobs } from "../../src/links/jobs/store/job-repository";
import { LinkJobsLive } from "../../src/links/jobs/store/link-jobs-live";
import {
  keepCanonical,
  markDirty,
} from "../../src/links/jobs/store/mark-dirty";
import {
  LinkModelLive,
  linkModelLayer,
} from "../../src/links/model/link-model-live";
import { seedModel } from "../../src/links/model/seed-model";
import { OrganizationId } from "../../src/schema/ids";
import { EventStoreLive } from "../../src/store/event-store-live";
import type { LedgerDb, LedgerTx } from "../../src/store/ledger-db";
import { textArray } from "../../src/store/pg-array";
import { DeadLetters, DeadLettersLive } from "../../src/sweeper/dead-letters";
import { wake } from "../../src/sweeper/sweep-queue";
import { deadLetter, requeueDead } from "../../src/sweeper/sweep-repository";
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

const markOf = (
  org: string,
  subjects: readonly string[],
  dueAt = new Date(Date.now() + 60_000)
) => ({ orgId: org, linkerVersion: seedModel.version, subjects, dueAt });

const markWithin = (
  org: string,
  subjects: readonly string[],
  maxWalk: number,
  dueAt?: Date
) =>
  Effect.flatMap(LedgerDatabase, (db) =>
    markDirty(db, markOf(org, subjects, dueAt), maxWalk)
  );

const bound = (target: object, key: PropertyKey) => {
  const value: unknown = Reflect.get(target, key);
  return typeof value === "function" ? value.bind(target) : value;
};

const withConnect = (db: LedgerDb, connect: () => Promise<unknown>) =>
  new Proxy(db, {
    get: (target, key) =>
      key === "$client"
        ? new Proxy(target.$client, {
            get: (pool, name) =>
              name === "connect" ? connect : bound(pool, name),
          })
        : bound(target, key),
  });

const textOf = (query: unknown) =>
  typeof query === "string"
    ? query
    : String((query as { text?: unknown } | undefined)?.text ?? "");

const afterQuery = (
  db: LedgerDb,
  hook: (text: string) => Promise<void>,
  onRelease: () => void = () => undefined
) =>
  withConnect(db, async () => {
    const client = await db.$client.connect();
    const query = client.query.bind(client) as (
      ...args: unknown[]
    ) => Promise<unknown>;
    return new Proxy(client, {
      get: (target, key) => {
        if (key === "query") {
          return async (...args: unknown[]) => {
            const result = await query(...args);
            await hook(textOf(args[0]));
            return result;
          };
        }
        if (key === "release") {
          onRelease();
        }
        return bound(target, key);
      },
    });
  });

const isWalk = (text: string) => text.includes("with recursive walk");

type Handled = [orgId: string, root: string][];

const counting = (handled: Handled) =>
  Layer.succeed(
    LinkJobHandler,
    LinkJobHandler.of({
      handle: (job) =>
        Effect.sync(() => {
          handled.push([job.orgId, job.root]);
          return { _tag: "skipped", reason: "no_judge" } as const;
        }),
    })
  );

const handledIn = (handled: Handled, org: string) =>
  handled.filter(([orgId]) => orgId === org).map(([, root]) => root);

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
const APPEND_BATCH = 100;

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
  parents: readonly string[] = [],
  source = SOURCE
) =>
  append(
    org,
    live(source, [
      note(subject, {
        subject,
        refs: parents.map((to) => ({ to, rel: "replies_to" })),
      }),
    ])
  );

const posted = (org: string, subjects: readonly string[]) =>
  Effect.gen(function* () {
    yield* seedSource(org, SOURCE);
    yield* append(
      org,
      live(
        SOURCE,
        subjects.map((subject) => note(subject, { subject }))
      )
    );
  });

const replyChain = (org: string, channel: string, length: number) =>
  Effect.gen(function* () {
    const subjects = Array.from(
      { length },
      (_, n) => `slack:${channel}/${String(n + 1).padStart(5, "0")}.000`
    );
    yield* seedSource(org, SOURCE);
    for (let from = 0; from < length; from += APPEND_BATCH) {
      yield* append(
        org,
        live(
          SOURCE,
          subjects.slice(from, from + APPEND_BATCH).map((subject, n) => {
            const parent = subjects[from + n - 1];
            return note(subject, {
              subject,
              refs: parent ? [{ to: parent, rel: "replies_to" }] : [],
            });
          })
        )
      );
    }
    return subjects;
  });

const staleReply = (org: string) =>
  Effect.gen(function* () {
    yield* seedSource(org, SOURCE);
    yield* seedSource(org, HIDDEN);
    yield* post(org, "slack:C1/1.000");
    yield* post(org, "slack:C1/2.000");
    yield* post(org, "slack:C1/3.000", ["slack:C1/2.000"], HIDDEN);
    yield* post(org, "slack:C1/3.000", ["slack:C1/1.000"]);
  });

const thread = (org: string) =>
  Effect.gen(function* () {
    yield* seedSource(org, SOURCE);
    yield* post(org, "slack:C1/1.000");
    yield* post(org, "slack:C1/2.000", ["slack:C1/1.000"]);
  });

const gainParent = (org: string) =>
  Effect.zipRight(
    post(org, "slack:C1/0.500"),
    post(org, "slack:C1/1.000", ["slack:C1/0.500"])
  );

type Store = LedgerDatabase | Effect.Effect.Context<ReturnType<typeof post>>;

const claimAs = (token: string) =>
  Effect.flatMap(LedgerDatabase, (db) =>
    Effect.promise(() => {
      const now = new Date();
      return claimJobs(db, 100, seedModel.version, {
        now,
        until: new Date(now.getTime() + 60_000),
        token,
        maxAttempts: MAX_ATTEMPTS,
      });
    })
  );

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
        yield* posted(org, ["github:acme/app/pull/1"]);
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
      yield* posted(org, ["linear:ENG-1"]);
      yield* dirty(org, ["linear:ENG-1"]);
      yield* makeDue(org);
      const taken = yield* claimAs("stale");
      expect(taken.filter((job) => job.orgId === org)).toHaveLength(1);
      yield* dirty(org, ["linear:ENG-1"]);
      expect(yield* jobsOf(org)).toMatchObject([
        { state: "pending", attempts: 0 },
      ]);
    })
  );

  test.effect(
    "a job re-marked by an earlier job of its batch is not dispatched",
    () =>
      Effect.gen(function* () {
        const org = "org_jobs_dispatch";
        const roots = ["linear:ENG-10", "linear:ENG-13"];
        const run = Runtime.runPromise(yield* Effect.runtime<LinkJobs>());
        yield* posted(org, roots);
        yield* dirty(org, roots);
        yield* makeDue(org);
        const handled: string[] = [];
        const remarking = Layer.succeed(
          LinkJobHandler,
          LinkJobHandler.of({
            handle: (job) =>
              Effect.promise(async () => {
                if (job.orgId === org) {
                  handled.push(job.root);
                  await run(
                    dirty(
                      org,
                      roots.filter((root) => root !== job.root)
                    )
                  );
                }
                return { _tag: "skipped", reason: "no_judge" } as const;
              }),
          })
        );
        yield* runWith(remarking);
        expect(handled).toHaveLength(1);
        expect(yield* jobsOf(org)).toMatchObject(
          roots.map((root) =>
            root === handled[0]
              ? { root, state: "skipped", attempts: 1 }
              : { root, state: "pending", attempts: 0 }
          )
        );
      })
  );

  test.effect(
    "an interrupted mark holds the org row lock, never a session lock, until its transaction ends",
    () =>
      Effect.gen(function* () {
        const org = "org_jobs_interrupted";
        const db = yield* LedgerDatabase;
        yield* thread(org);
        let reached: () => void = () => undefined;
        const atWalk = new Promise<void>((resolve) => {
          reached = () => resolve();
        });
        let resume: () => void = () => undefined;
        const resumed = new Promise<void>((resolve) => {
          resume = () => resolve();
        });
        let released = false;
        const paused = afterQuery(
          db,
          async (text) => {
            if (isWalk(text)) {
              reached();
              await resumed;
            }
          },
          () => {
            released = true;
          }
        );
        const free = Effect.map(
          rows<{ free: number }>(
            sql`select count(*)::int as free from (
              select 1 from ledger.link_marks where org_id = ${org} for update skip locked) t`
          ),
          ([row]) => row?.free === 1
        );
        const sessionLocks = Effect.map(
          rows<{ held: number }>(
            sql`select count(*)::int as held from pg_locks where locktype = 'advisory'`
          ),
          ([row]) => row?.held
        );
        const mark = yield* Effect.fork(
          markDirty(paused, markOf(org, ["slack:C1/2.000"]), 10_000)
        );
        yield* Effect.promise(() => atWalk);
        const stopping = yield* Effect.fork(Fiber.interrupt(mark));
        yield* Effect.sleep("150 millis");
        const whileRunning = yield* free;
        const advisoryLocks = yield* sessionLocks;
        const releasedEarly = released;
        resume();
        yield* Fiber.join(stopping);
        expect({ whileRunning, advisoryLocks, releasedEarly }).toEqual({
          whileRunning: false,
          advisoryLocks: 0,
          releasedEarly: false,
        });
        expect(released).toBe(true);
        expect(yield* free).toBe(true);
        expect(yield* rootsOf(org)).toEqual(["slack:C1/1.000"]);
      })
  );

  test.effect(
    "a claim committed during a mark's walk retries the mark, not fails it",
    () =>
      Effect.gen(function* () {
        const org = "org_jobs_conflict";
        const db = yield* LedgerDatabase;
        const run = Runtime.runPromise(yield* Effect.runtime<Store>());
        yield* posted(org, ["linear:ENG-14"]);
        yield* Effect.orDie(markWithin(org, ["linear:ENG-14"], 10_000));
        let walks = 0;
        const raced = afterQuery(db, async (text) => {
          if (isWalk(text)) {
            walks += 1;
            if (walks === 1) {
              await run(
                execute(sql`
                  update ledger.link_jobs set state = 'leased', lease_token = 'mid', attempts = 1
                  where org_id = ${org}`)
              );
            }
          }
        });
        yield* Effect.orDie(
          markDirty(raced, markOf(org, ["linear:ENG-14"]), 10_000)
        );
        expect(walks).toBe(2);
        expect(yield* jobsOf(org)).toMatchObject([
          { root: "linear:ENG-14", state: "pending", attempts: 0 },
        ]);
      })
  );

  test.effect(
    "a preflight that fails for one org leaves another org's claims to run",
    () =>
      Effect.gen(function* () {
        const orgs = ["org_jobs_preflight_down", "org_jobs_preflight_up"].map(
          (org) => OrganizationId.make(org)
        );
        const db = yield* LedgerDatabase;
        for (const org of orgs) {
          yield* posted(org, ["linear:ENG-11"]);
          yield* dirty(org, ["linear:ENG-11"]);
          yield* makeDue(org);
        }
        const taken = (yield* claimAs("split"))
          .filter((job) => orgs.includes(job.orgId))
          .toSorted((left, right) => left.orgId.localeCompare(right.orgId));
        let connects = 0;
        const flaky = withConnect(db, () => {
          connects += 1;
          return connects === 1
            ? Promise.reject(new Error("connection refused"))
            : db.$client.connect();
        });
        const kept = yield* keepCanonical(flaky, taken, new Date(), 10_000);
        expect(kept.map((job) => job.orgId)).toEqual([orgs[1]]);
      })
  );

  test.effect("an expired lease is claimed again", () =>
    Effect.gen(function* () {
      const org = "org_jobs_expired";
      yield* posted(org, ["linear:ENG-2"]);
      yield* execute(sql`
        insert into ledger.link_jobs (org_id, root, linker_version, due_at, state, attempts, lease_until, lease_token)
        values (${org}, 'linear:ENG-2', ${seedModel.version}, now() - interval '5 minutes', 'leased', 1, now() - interval '1 minute', 'gone')`);
      yield* runOnce;
      expect(yield* jobsOf(org)).toMatchObject([
        { state: "skipped", reason: "no_judge", attempts: 2 },
      ]);
    })
  );

  test.effect("the same root in two orgs gets two jobs", () =>
    Effect.gen(function* () {
      for (const org of ["org_jobs_a", "org_jobs_b"]) {
        yield* posted(org, ["linear:ENG-3"]);
        yield* dirty(org, ["linear:ENG-3"]);
      }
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
        expect(yield* rootsOf(org)).toEqual(["slack:C1/1.000"]);
      }
    })
  );

  test.effect("a reply to a reply marks the top of its thread", () =>
    Effect.gen(function* () {
      const org = "org_jobs_chain";
      yield* thread(org);
      yield* post(org, "slack:C1/3.000", ["slack:C1/2.000"]);
      yield* dirty(org, ["slack:C1/3.000", "slack:C1/2.000"]);
      expect(yield* rootsOf(org)).toEqual(["slack:C1/1.000"]);
    })
  );

  test.effect("a thread of any depth has one root", () =>
    Effect.gen(function* () {
      const org = "org_jobs_deep";
      const subjects = yield* replyChain(org, "C2", 11);
      yield* dirty(org, [subjects[10] ?? "", subjects[5] ?? ""]);
      expect(yield* rootsOf(org)).toEqual([subjects[0]]);
    })
  );

  test.effect(
    "a 1,000-deep thread marked from 100 members takes one root within 5 s",
    () =>
      Effect.gen(function* () {
        const org = "org_jobs_long";
        const subjects = yield* replyChain(org, "C6", 1000);
        const started = Date.now();
        yield* dirty(
          org,
          subjects.filter((_, n) => n % 10 === 9)
        );
        expect(Date.now() - started).toBeLessThan(5000);
        expect(yield* rootsOf(org)).toEqual([subjects[0]]);
      })
  );

  test.effect(
    "a member past the cap is quarantined on its own, its root still runs, and only a mark of that member repairs it",
    () =>
      Effect.gen(function* () {
        const org = "org_jobs_bound";
        const subjects = yield* replyChain(org, "C7", 12);
        const [root = "", deep = "", leaf = ""] = [0, 10, 11].map(
          (n) => subjects[n]
        );
        yield* Effect.orDie(markWithin(org, [root, leaf, deep], 10));
        const quarantined = {
          state: "failed",
          reason: "thread_too_large",
          attempts: 0,
        };
        const held = [
          { root: deep, ...quarantined },
          { root: leaf, ...quarantined },
        ];
        expect(yield* jobsOf(org)).toMatchObject([
          { root, state: "pending" },
          ...held,
        ]);
        yield* makeDue(org);
        const handled: Handled = [];
        yield* runWith(counting(handled));
        expect(handledIn(handled, org)).toEqual([root]);
        yield* Effect.orDie(markWithin(org, [root], 10));
        expect(yield* jobsOf(org)).toMatchObject([
          { root, state: "pending" },
          ...held,
        ]);
        yield* Effect.orDie(markWithin(org, [leaf, deep], 12));
        expect(yield* jobsOf(org)).toMatchObject([{ root, state: "pending" }]);
      })
  );

  test.effect(
    "replies past the cap to an absent root are quarantined, not searched without bound",
    () =>
      Effect.gen(function* () {
        const org = "org_jobs_fan";
        yield* seedSource(org, SOURCE);
        const replies = Array.from(
          { length: 11 },
          (_, n) => `slack:C10/${String(n + 2).padStart(2, "0")}.000`
        );
        yield* append(
          org,
          live(
            SOURCE,
            replies.map((subject) =>
              note(subject, {
                subject,
                refs: [{ to: "slack:C10/01.000", rel: "replies_to" }],
              })
            )
          )
        );
        yield* Effect.orDie(markWithin(org, [replies[5] ?? ""], 10));
        expect(yield* jobsOf(org)).toMatchObject([
          { root: replies[5], state: "failed", reason: "thread_too_large" },
        ]);
        yield* Effect.orDie(markWithin(org, [replies[5] ?? ""], 12));
        expect(yield* rootsOf(org)).toEqual([replies[0]]);
      })
  );

  test.effect(
    "a mark of more small threads than the cap is split, not failed",
    () =>
      Effect.gen(function* () {
        const org = "org_jobs_many";
        const roots = Array.from(
          { length: 25 },
          (_, n) => `linear:ENG-${200 + n}`
        );
        yield* posted(org, roots);
        yield* Effect.orDie(markWithin(org, roots, 10));
        expect(yield* rootsOf(org)).toEqual(roots.toSorted());
      })
  );

  test.effect("a reply cycle has one root, whichever member is marked", () =>
    Effect.gen(function* () {
      const org = "org_jobs_cycle";
      yield* seedSource(org, SOURCE);
      yield* post(org, "slack:C3/1.000", ["slack:C3/2.000"]);
      yield* post(org, "slack:C3/2.000", ["slack:C3/1.000"]);
      yield* post(org, "slack:C3/3.000", ["slack:C3/2.000"]);
      yield* dirty(org, ["slack:C3/2.000"]);
      yield* dirty(org, ["slack:C3/3.000", "slack:C3/1.000"]);
      expect(yield* rootsOf(org)).toEqual(["slack:C3/1.000"]);
    })
  );

  test.effect("a root is always a subject with a visible event", () =>
    Effect.gen(function* () {
      const org = "org_jobs_hidden";
      yield* seedSource(org, SOURCE);
      yield* seedSource(org, HIDDEN);
      yield* post(org, "slack:C4/1.000", [], HIDDEN);
      yield* post(org, "slack:C4/2.000", ["slack:C4/1.000"]);
      yield* post(org, "slack:C4/3.000");
      yield* post(org, "slack:C4/4.000", ["slack:C4/3.000"], HIDDEN);
      yield* setSourceEnabled(org, HIDDEN, false);
      yield* dirty(org, ["slack:C4/1.000", "slack:C4/4.000", "linear:NOPE-1"]);
      expect(yield* rootsOf(org)).toEqual([]);
      yield* dirty(org, ["slack:C4/2.000"]);
      expect(yield* rootsOf(org)).toEqual(["slack:C4/2.000"]);
    })
  );

  test.effect(
    "replies to an absent or hidden thread root share the least reply as root",
    () =>
      Effect.gen(function* () {
        const org = "org_jobs_orphans";
        yield* seedSource(org, SOURCE);
        yield* seedSource(org, HIDDEN);
        yield* post(org, "slack:C5/1.000", [], HIDDEN);
        for (const channel of ["C5", "C9"]) {
          const parent = `slack:${channel}/1.000`;
          yield* post(org, `slack:${channel}/3.000`, [parent]);
          yield* post(org, `slack:${channel}/2.000`, [parent]);
          yield* post(org, `slack:${channel}/4.000`, [
            `slack:${channel}/3.000`,
          ]);
        }
        yield* setSourceEnabled(org, HIDDEN, false);
        yield* dirty(org, ["slack:C5/4.000"]);
        yield* dirty(org, ["slack:C5/2.000", "slack:C9/3.000"]);
        yield* dirty(org, ["slack:C9/4.000"]);
        expect(yield* rootsOf(org)).toEqual([
          "slack:C5/2.000",
          "slack:C9/2.000",
        ]);
      })
  );

  test.effect("two parents named at one seq resolve to the least", () =>
    Effect.gen(function* () {
      const org = "org_jobs_tie";
      yield* seedSource(org, SOURCE);
      yield* post(org, "slack:C8/2.000");
      yield* post(org, "slack:C8/1.000");
      yield* post(org, "slack:C8/3.000", ["slack:C8/2.000", "slack:C8/1.000"]);
      yield* dirty(org, ["slack:C8/3.000"]);
      expect(yield* rootsOf(org)).toEqual(["slack:C8/1.000"]);
    })
  );

  test.effect("a root that gains a parent leaves one job", () =>
    Effect.gen(function* () {
      const org = "org_jobs_gains";
      yield* thread(org);
      yield* dirty(org, ["slack:C1/2.000"]);
      yield* post(org, "slack:C1/0.500");
      yield* post(org, "slack:C1/1.000", ["slack:C1/0.500"]);
      yield* dirty(org, ["slack:C1/1.000"]);
      expect(yield* rootsOf(org)).toEqual(["slack:C1/0.500"]);
    })
  );

  test.effect("a hidden or erased root leaves one job for its replies", () =>
    Effect.gen(function* () {
      for (const [org, hide] of [
        [
          "org_jobs_root_hidden",
          (at: string) => setSourceEnabled(at, HIDDEN, false),
        ],
        ["org_jobs_root_erased", eraseSource],
      ] as const) {
        yield* seedSource(org, SOURCE);
        yield* seedSource(org, HIDDEN);
        yield* post(org, "slack:C1/1.000", [], HIDDEN);
        yield* post(org, "slack:C1/2.000", ["slack:C1/1.000"]);
        yield* dirty(org, ["slack:C1/2.000"]);
        yield* hide(org);
        yield* dirty(org, ["slack:C1/2.000"]);
        expect(yield* rootsOf(org)).toEqual(["slack:C1/2.000"]);
      }
    })
  );

  test.effect(
    "a hidden or erased member of a reply cycle moves its root and leaves one job",
    () =>
      Effect.gen(function* () {
        for (const [org, hide] of [
          [
            "org_jobs_cycle_hidden",
            (at: string) => setSourceEnabled(at, HIDDEN, false),
          ],
          ["org_jobs_cycle_erased", eraseSource],
        ] as const) {
          yield* seedSource(org, SOURCE);
          yield* seedSource(org, HIDDEN);
          yield* post(org, "slack:C1/1.000", ["slack:C1/2.000"]);
          yield* post(org, "slack:C1/2.000", ["slack:C1/3.000"]);
          yield* post(org, "slack:C1/3.000", ["slack:C1/1.000"], HIDDEN);
          yield* dirty(org, ["slack:C1/2.000"]);
          expect(yield* rootsOf(org)).toEqual(["slack:C1/1.000"]);
          yield* hide(org);
          yield* dirty(org, ["slack:C1/1.000"]);
          expect(yield* rootsOf(org)).toEqual(["slack:C1/2.000"]);
        }
      })
  );

  test.effect(
    "a reply arriving between a mark's walk and its write leaves one job",
    () =>
      Effect.gen(function* () {
        const org = "org_jobs_interleaved";
        const db = yield* LedgerDatabase;
        const run = Runtime.runPromise(yield* Effect.runtime<Store>());
        yield* thread(org);
        let waiting: Promise<void> | undefined;
        const paused = afterQuery(db, async (text) => {
          if (waiting === undefined && isWalk(text)) {
            await run(gainParent(org));
            waiting = run(
              Effect.orDie(markWithin(org, ["slack:C1/1.000"], 10_000))
            );
            await run(Effect.sleep("300 millis"));
          }
        });
        yield* Effect.orDie(
          markDirty(paused, markOf(org, ["slack:C1/1.000"]), 10_000)
        );
        yield* Effect.promise(() => waiting ?? Promise.resolve());
        expect(yield* rootsOf(org)).toEqual(["slack:C1/0.500"]);
      })
  );

  test.effect(
    "a mark split across several walks reads one snapshot of the graph",
    () =>
      Effect.gen(function* () {
        const org = "org_jobs_split_snapshot";
        const db = yield* LedgerDatabase;
        const run = Runtime.runPromise(yield* Effect.runtime<Store>());
        yield* thread(org);
        yield* post(org, "linear:ENG-12");
        let walks = 0;
        const paused = afterQuery(db, async (text) => {
          if (isWalk(text)) {
            walks += 1;
            if (walks === 3) {
              await run(gainParent(org));
            }
          }
        });
        const subjects = ["slack:C1/2.000", "linear:ENG-12", "slack:C1/1.000"];
        yield* Effect.orDie(markDirty(paused, markOf(org, subjects), 2));
        expect(walks).toBe(5);
        expect(yield* rootsOf(org)).toEqual([
          "linear:ENG-12",
          "slack:C1/1.000",
        ]);
        yield* Effect.orDie(markWithin(org, ["slack:C1/1.000"], 2));
        expect(yield* rootsOf(org)).toEqual([
          "linear:ENG-12",
          "slack:C1/0.500",
        ]);
      })
  );

  test.effect(
    "a smaller reply to an absent root takes the root and retires the old one",
    () =>
      Effect.gen(function* () {
        const org = "org_jobs_sibling_moved";
        yield* seedSource(org, SOURCE);
        yield* post(org, "slack:C1/3.000", ["slack:C1/1.000"]);
        yield* dirty(org, ["slack:C1/3.000"]);
        yield* post(org, "slack:C1/2.000", ["slack:C1/1.000"]);
        yield* dirty(org, ["slack:C1/2.000"]);
        expect(yield* rootsOf(org)).toEqual(["slack:C1/2.000"]);
      })
  );

  test.effect(
    "a leased job whose root moved is retired and its canonical root left pending",
    () =>
      Effect.gen(function* () {
        const org = "org_jobs_lease_moved";
        yield* seedSource(org, SOURCE);
        yield* post(org, "slack:C1/2.000", ["slack:C1/1.000"]);
        yield* dirty(org, ["slack:C1/2.000"]);
        yield* post(org, "slack:C1/1.000");
        yield* makeDue(org);
        const handled: Handled = [];
        yield* runWith(counting(handled));
        expect(handledIn(handled, org)).toEqual([]);
        expect(yield* jobsOf(org)).toMatchObject([
          { root: "slack:C1/1.000", state: "pending", attempts: 0 },
        ]);
      })
  );

  test.effect(
    "a superseded or rejected reply edge moves the root, and the lease retires the old one",
    () =>
      Effect.gen(function* () {
        const refs = (org: string, subject: string) =>
          sql`(select ${subject} union all select id from ledger.events where org_id = ${org} and subject = ${subject})`;
        const edge = (org: string) =>
          sql`org_id = ${org} and rel = 'replies_to' and until_seq is null
            and from_ref in ${refs(org, "slack:C1/2.000")} and to_ref in ${refs(org, "slack:C1/1.000")}`;
        for (const [org, drop] of [
          [
            "org_jobs_superseded",
            (at: string) =>
              sql`update ledger.edges set until_seq = seq + 1 where ${edge(at)}`,
          ],
          [
            "org_jobs_rejected",
            (at: string) =>
              sql`insert into ledger.edges (org_id, key, from_ref, to_ref, rel, rel_class, tier, confidence, origin, basis, event_id, seq)
                select org_id, key || '\\x00'::bytea, from_ref, to_ref, rel, rel_class, 'rejected', 1, 'log', basis, event_id, seq
                from ledger.edges where ${edge(at)}`,
          ],
        ] as const) {
          yield* seedSource(org, SOURCE);
          yield* post(org, "slack:C1/1.000", ["slack:C1/2.000"]);
          yield* post(org, "slack:C1/2.000", ["slack:C1/1.000"]);
          yield* dirty(org, ["slack:C1/2.000"]);
          expect(yield* rootsOf(org)).toEqual(["slack:C1/1.000"]);
          yield* execute(drop(org));
          yield* makeDue(org);
          const handled: Handled = [];
          yield* runWith(counting(handled));
          expect(yield* jobsOf(org)).toMatchObject([
            { root: "slack:C1/2.000", state: "pending", attempts: 0 },
          ]);
          yield* runWith(counting(handled));
          expect(handledIn(handled, org)).toEqual(["slack:C1/2.000"]);
          expect(yield* jobsOf(org)).toMatchObject([
            { root: "slack:C1/2.000", state: "skipped", attempts: 1 },
          ]);
        }
      })
  );

  test.effect(
    "the sweeper takes rows in the order marks do, so the two never deadlock",
    () =>
      Effect.gen(function* () {
        const db = yield* LedgerDatabase;
        const roots = ["linear:ENG-301", "linear:ENG-302", "linear:ENG-303"];
        for (const [org, state, sweep] of [
          [
            "org_jobs_sweep_dead",
            "leased",
            () => deadLetter(db, "link_jobs", new Date(), MAX_ATTEMPTS),
          ],
          [
            "org_jobs_sweep_requeue",
            "failed",
            () =>
              requeueDead(
                db,
                "link_jobs",
                "org_jobs_sweep_requeue",
                MAX_ATTEMPTS
              ),
          ],
        ] as const) {
          yield* posted(org, roots);
          yield* execute(sql`
            insert into ledger.link_jobs (org_id, root, linker_version, due_at, state, attempts, lease_until)
            select ${org}, r.root, ${seedModel.version}, now(), ${state}, ${MAX_ATTEMPTS}, now() - interval '1 second'
            from unnest(${textArray(roots)}) as r(root)
            order by r.root desc`);
          const holder = yield* Effect.fork(
            Effect.promise(() =>
              db.transaction(async (tx) => {
                await tx.execute(sql`
                  select 1 from ledger.link_jobs
                  where org_id = ${org} and root = ${roots[1]} for update`);
                await tx.execute(sql`select pg_sleep(0.6)`);
              })
            )
          );
          yield* Effect.sleep("150 millis");
          let walks = 0;
          const counted = afterQuery(db, (text) => {
            walks += isWalk(text) ? 1 : 0;
            return Promise.resolve();
          });
          const mark = yield* Effect.fork(
            Effect.orDie(markDirty(counted, markOf(org, roots), 10_000))
          );
          yield* Effect.sleep("150 millis");
          yield* Effect.promise(async () => {
            await sweep();
          });
          yield* Fiber.join(mark);
          yield* Fiber.join(holder);
          expect(walks).toBe(1);
          expect(yield* jobsOf(org)).toMatchObject(
            roots.map((root) => ({ root, state: "pending", attempts: 0 }))
          );
        }
      })
  );

  test.effect("overlapping marks running at once never deadlock", () =>
    Effect.gen(function* () {
      const org = "org_jobs_concurrent";
      const roots = Array.from(
        { length: 40 },
        (_, n) => `linear:ENG-${100 + n}`
      );
      yield* posted(org, roots);
      const mark = (subjects: readonly string[]) =>
        Effect.orDie(markWithin(org, subjects, 10_000));
      yield* mark(roots);
      for (let round = 0; round < 20; round += 1) {
        yield* Effect.all([mark(roots), mark(roots.toReversed())], {
          concurrency: "unbounded",
        });
      }
      expect(yield* rootsOf(org)).toHaveLength(roots.length);
    })
  );

  test.effect("markDirty takes the pool, never a caller's transaction", () =>
    Effect.sync(() => {
      expectTypeOf<LedgerTx>().not.toMatchTypeOf<
        Parameters<typeof markDirty>[0]
      >();
    })
  );

  test.effect("a mark applied late never pulls due_at earlier", () =>
    Effect.gen(function* () {
      const org = "org_jobs_order";
      yield* posted(org, ["linear:ENG-5"]);
      const at = Date.now() + 120_000;
      for (const due of [at + 500, at]) {
        yield* Effect.orDie(
          markWithin(org, ["linear:ENG-5"], 10, new Date(due))
        );
      }
      const [job] = yield* jobsOf(org);
      expect(new Date(job?.due_at ?? 0).getTime()).toBe(at + 500);
    })
  );

  test.effect("one failing job spends no attempt of the others", () =>
    Effect.gen(function* () {
      const org = "org_jobs_isolated";
      const subjects = ["linear:ENG-6", FAILING, "linear:ENG-7"];
      yield* posted(org, subjects);
      yield* dirty(org, subjects);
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
        yield* posted(org, [FAILING]);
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
      yield* posted(org, ["linear:ENG-4"]);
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
