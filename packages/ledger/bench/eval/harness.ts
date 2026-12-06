import { sql } from "drizzle-orm";
import { Duration, Effect, Layer } from "effect";
import type { Directory } from "../../src/api/directory";
import { IntakeLimits, IntakeLimitsLive } from "../../src/intake/intake-limits";
import { LinkJobs } from "../../src/links/jobs/link-jobs";
import { LinkMarker } from "../../src/links/jobs/link-marker";
import { ExtractLinksLive } from "../../src/links/jobs/store/extract-links-live";
import { LinkJobsLive } from "../../src/links/jobs/store/link-jobs-live";
import { LinkMarkerLive } from "../../src/links/jobs/store/link-marker-live";
import type { LinkJudge } from "../../src/links/judge/link-judge";
import { LinkModelLive } from "../../src/links/model/link-model-live";
import { OrganizationId } from "../../src/schema/ids";
import { EventStoreLive } from "../../src/store/event-store-live";
import { textArray } from "../../src/store/pg-array";
import { WorkDeriverLive } from "../../src/work/store/work-deriver-live";
import { WorkDeriver } from "../../src/work/work-deriver";
import { execute, rows, withStore } from "../../tests/support/test-store";
import { orgKey } from "./ingest";

const WORKERS = 6;
const MAX_ROUNDS = 5;

const EvalLimits = Layer.effect(
  IntakeLimits,
  Effect.map(IntakeLimits, (limits) => ({
    ...limits,
    lease: Duration.minutes(30),
  }))
).pipe(Layer.provide(IntakeLimitsLive));

export const evalLayer = <E>(judge: Layer.Layer<LinkJudge | Directory, E>) =>
  withStore(
    Layer.mergeAll(
      EventStoreLive,
      LinkMarkerLive.pipe(
        Layer.provideMerge(
          LinkJobsLive.pipe(
            Layer.provide(
              Layer.mergeAll(
                ExtractLinksLive.pipe(
                  Layer.provide(Layer.mergeAll(LinkModelLive, judge))
                ),
                LinkModelLive,
                EvalLimits
              )
            )
          )
        )
      ),
      WorkDeriverLive.pipe(Layer.provide(LinkModelLive))
    )
  );

const keys = (orgs: readonly string[]) => textArray(orgs.map(orgKey));

interface StateCount {
  readonly reason: string | null;
  readonly state: string;
  readonly total: number;
}

export const jobStates = (orgs: readonly string[]) =>
  rows<StateCount>(sql`
    select state, reason, count(*)::int as total from ledger.link_jobs
    where org_id = any(${keys(orgs)}) group by state, reason order by state`);

const open = (orgs: readonly string[]) =>
  Effect.map(jobStates(orgs), (found) =>
    found
      .filter(({ state }) => state === "pending" || state === "leased")
      .reduce((sum, { total }) => sum + total, 0)
  );

const drain = Effect.flatMap(LinkJobs, (jobs) =>
  jobs.runOnce.pipe(Effect.repeat({ while: (claimed) => claimed > 0 }))
);

const round = (orgs: readonly string[]) =>
  Effect.gen(function* () {
    yield* Effect.flatMap(LinkMarker, (marker) => marker.catchUp);
    yield* execute(
      sql`update ledger.link_jobs set due_at = now() - interval '1 second' where org_id = any(${keys(orgs)}) and state = 'pending'`
    );
    yield* Effect.all(
      Array.from({ length: WORKERS }, () => drain),
      { concurrency: "unbounded", discard: true }
    );
    return yield* open(orgs);
  });

export const linkAll = (orgs: readonly string[]) =>
  Effect.iterate(
    { rounds: 0, left: Number.POSITIVE_INFINITY },
    {
      while: ({ rounds, left }) => left > 0 && rounds < MAX_ROUNDS,
      body: ({ rounds }) =>
        Effect.map(round(orgs), (left) => ({ rounds: rounds + 1, left })),
    }
  ).pipe(Effect.orDie);

export const deriveWork = (org: string) =>
  Effect.flatMap(WorkDeriver, (deriver) =>
    deriver.derive(OrganizationId.make(orgKey(org)), 0)
  ).pipe(Effect.orDie);

export interface MemberRow {
  readonly kind: string;
  readonly subject: string;
  readonly work_id: string;
}

export const membersOf = (org: string) =>
  rows<MemberRow>(sql`
    select subject, work_id, kind from ledger.work_members
    where org_id = ${orgKey(org)} and until_seq is null`);

export interface EdgeRow {
  readonly confidence: number | null;
  readonly from: string;
  readonly origin: string;
  readonly rel: string;
  readonly rel_class: string;
  readonly tier: string;
  readonly to: string;
}

export const edgesOf = (org: string) =>
  rows<EdgeRow>(sql`
    select coalesce(f.subject, g.from_ref) as "from", coalesce(t.subject, g.to_ref) as "to",
      g.rel, g.rel_class, g.tier, g.confidence, g.origin
    from ledger.edges g
    left join ledger.events f on f.org_id = g.org_id and f.id = g.from_ref
    left join ledger.events t on t.org_id = g.org_id and t.id = g.to_ref
    where g.org_id = ${orgKey(org)} and g.until_seq is null`);
