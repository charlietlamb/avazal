import { agentRun } from "@avazal/db/schema";
import { FINAL_STATES } from "@avazal/schema/agents/runs/events";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { RunOverlap } from "@avazal/schema/ambient/triggers/errors";
import { and, count, eq, gt, gte, notInArray, sql } from "drizzle-orm";
import { Array as Arr, Duration, Effect, Option, Schema } from "effect";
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

const activeRun = async (
  tx: RunTx,
  run: NewRun,
  quota: RunQuota,
  since: Date
) => {
  if (quota.thread === undefined && !quota.overlap) {
    return;
  }
  const [active] = await tx
    .select({ id: agentRun.id })
    .from(agentRun)
    .where(
      and(
        triggerRuns(run, quota),
        quota.thread === undefined
          ? undefined
          : eq(agentRun.threadKey, quota.thread),
        notInArray(agentRun.state, [...FINAL_STATES]),
        gt(agentRun.createdAt, since)
      )
    )
    .limit(1);
  return active?.id;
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
    origin: Pick<RunQuota, "cause" | "match" | "thread" | "triggerId"> | null,
    approvals: StartSnapshot | null
  ) {
    const at = yield* now;
    const full = {
      ...run,
      model: run.model ?? null,
      executor: run.executor ?? "connected",
      nativeInput: run.nativeInput ?? null,
      nativeResult: null,
      nativeProgress: run.nativeProgress ?? null,
      modelFallback: run.modelFallback ?? null,
      lastSeq: 0,
      watch: true,
      leaseOwner: run.executor === "native" ? null : "starting",
      leaseUntil: run.executor === "native" ? null : yield* later(START_GRACE),
      reply: null,
      triggerId: origin?.triggerId ?? null,
      triggerCause: origin?.cause ?? null,
      match: origin?.match ?? null,
      threadKey: origin?.thread ?? null,
      captain: run.captain ?? null,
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
          return run.executor === "native" || isFinal(existing.state)
            ? "existing"
            : { active: run.id };
        }
        const active = await activeRun(tx, run, quota, overlapSince);
        if (active !== undefined) {
          return { active };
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
    if (typeof outcome === "object") {
      return yield* new RunOverlap({
        message: "This trigger already has a run in progress.",
        runId: Schema.decodeUnknownSync(AgentRunId)(outcome.active),
      });
    }
    return inserted(full, outcome === "created");
  });

  return { create, createWithin };
};
