import { agentRun } from "@avazal/db/schema";
import { FINAL_STATES } from "@avazal/schema/agents/runs/events";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { RunOverlap } from "@avazal/schema/ambient/triggers/errors";
import { and, count, eq, gt, gte, notInArray, sql } from "drizzle-orm";
import { Array as Arr, Duration, Effect, Option, Schema } from "effect";
import type { RunRow } from "./run-rows";
import type { RunTx, StoreContext } from "./run-store-context";
import { makePrepareRun } from "./run-store-prepare";
import {
  DailyRunLimit,
  HourlyRunLimit,
  type NewRun,
  type RunQuota,
  type StartSnapshot,
} from "./run-store-shape";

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
  context: StoreContext,
  overlapMax: Duration.Duration
) => {
  const { db } = context;
  const prepare = makePrepareRun(context);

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
