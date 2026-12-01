import { agentRun } from "@avazal/db/schema";
import { FINAL_STATES } from "@avazal/schema/agents/runs/events";
import { RunOverlap } from "@avazal/schema/ambient/triggers/errors";
import { and, count, eq, gt, gte, notInArray, sql } from "drizzle-orm";
import { Array as Arr, Duration, Effect, Option } from "effect";
import type { RunRow } from "./run-rows";
import type { RunTx, StoreContext } from "./run-store-context";
import {
  DailyRunLimit,
  HourlyRunLimit,
  type NewRun,
  type RunQuota,
  type StartSnapshot,
} from "./run-store-shape";
import { SealedRuns } from "./sealed-rows";

const START_GRACE = Duration.minutes(2);

const isFinal = (state: string) =>
  FINAL_STATES.some((final) => final === state);

const triggerRuns = (run: NewRun, quota: RunQuota) =>
  and(
    eq(agentRun.organizationId, run.organizationId),
    eq(agentRun.triggerId, quota.triggerId)
  );

const hasActiveRun = async (
  tx: RunTx,
  run: NewRun,
  quota: RunQuota,
  since: Date
) => {
  const [active] = await tx
    .select({ id: agentRun.id })
    .from(agentRun)
    .where(
      and(
        triggerRuns(run, quota),
        notInArray(agentRun.state, [...FINAL_STATES]),
        gt(agentRun.createdAt, since)
      )
    )
    .limit(1);
  return active !== undefined;
};

const runsSince = async (
  tx: RunTx,
  run: NewRun,
  quota: RunQuota,
  since: Date
) => {
  const [found] = await tx
    .select({ total: count() })
    .from(agentRun)
    .where(and(triggerRuns(run, quota), gte(agentRun.createdAt, since)));
  return found?.total ?? 0;
};

const capped = async (tx: RunTx, run: NewRun, quota: RunQuota) => {
  if ((await runsSince(tx, run, quota, quota.since)) >= quota.limit) {
    return "full" as const;
  }
  const { hourly } = quota;
  return hourly !== undefined &&
    (await runsSince(tx, run, quota, hourly.since)) >= hourly.limit
    ? ("hourly" as const)
    : undefined;
};

const inserted = (full: RunRow, wasInserted: boolean) =>
  wasInserted
    ? Option.some({ ...full, leaseOwner: null, leaseUntil: null })
    : Option.none();

export const makeRunCreate = (
  { db, sealed, now, later }: StoreContext,
  overlapMax: Duration.Duration
) => {
  const prepare = Effect.fn("RunStore.prepare")(function* (
    run: NewRun,
    origin: Pick<RunQuota, "cause" | "match" | "triggerId"> | null,
    approvals: StartSnapshot | null
  ) {
    const at = yield* now;
    const full = {
      ...run,
      lastSeq: 0,
      watch: true,
      leaseOwner: "starting",
      leaseUntil: yield* later(START_GRACE),
      reply: null,
      triggerId: origin?.triggerId ?? null,
      triggerCause: origin?.cause ?? null,
      match: origin?.match ?? null,
      captain: null,
      preapproved: approvals?.preapproved ?? null,
      places: approvals?.places ?? null,
      reads: approvals?.reads ?? null,
      routes: approvals?.routes ?? null,
      outcome: null,
      deliveries: null,
      createdAt: at,
      updatedAt: at,
    };
    const [sealedRow] = yield* sealed.seal(SealedRuns, [full]);
    if (sealedRow === undefined) {
      return yield* Effect.die(new Error("sealing returned no row"));
    }
    return { full, sealedRow };
  });

  const create = Effect.fn("RunStore.create")(function* (run: NewRun) {
    const { full, sealedRow } = yield* prepare(run, null, null);
    const ids = yield* Effect.promise(() =>
      db
        .insert(agentRun)
        .values(sealedRow)
        .onConflictDoNothing()
        .returning({ id: agentRun.id })
    );
    return inserted(full, Arr.isNonEmptyReadonlyArray(ids));
  });

  const createWithin = Effect.fn("RunStore.createWithin")(function* (
    run: NewRun,
    quota: RunQuota,
    approvals?: StartSnapshot
  ) {
    const { full, sealedRow } = yield* prepare(run, quota, approvals ?? null);
    const overlapSince = new Date(
      full.createdAt.getTime() - Duration.toMillis(overlapMax)
    );
    const outcome = yield* Effect.promise(() =>
      db.transaction(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtext(${quota.triggerId}))`
        );
        const [existing] = await tx
          .select({ state: agentRun.state })
          .from(agentRun)
          .where(eq(agentRun.id, run.id));
        if (existing !== undefined) {
          return isFinal(existing.state) ? "existing" : "overlap";
        }
        if (
          quota.overlap &&
          (await hasActiveRun(tx, run, quota, overlapSince))
        ) {
          return "overlap" as const;
        }
        const refused = await capped(tx, run, quota);
        if (refused !== undefined) {
          return refused;
        }
        await tx.insert(agentRun).values(sealedRow);
        return "created" as const;
      })
    );
    if (outcome === "full") {
      return yield* new DailyRunLimit();
    }
    if (outcome === "hourly") {
      return yield* new HourlyRunLimit();
    }
    if (outcome === "overlap") {
      return yield* new RunOverlap({
        message: "This trigger already has a run in progress.",
      });
    }
    return inserted(full, outcome === "created");
  });

  return { create, createWithin };
};
