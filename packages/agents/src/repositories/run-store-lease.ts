import { agentRun } from "@avazal/db/schema";
import { FINAL_STATES } from "@avazal/schema/agents/runs/events";
import {
  and,
  asc,
  eq,
  inArray,
  isNull,
  lte,
  notInArray,
  or,
  sql,
} from "drizzle-orm";
import { Array as Arr, type Duration, Effect, Option } from "effect";
import type { RunWake } from "../services/run-wake";
import type { StoreContext } from "./run-store-context";
import { SealedRuns } from "./sealed-rows";

export const makeRunLease = (
  { db, sealed, now, later, patch, patched }: StoreContext,
  runWake: (typeof RunWake)["Service"]
) => {
  const owned = (runId: string, owner: string) =>
    and(eq(agentRun.id, runId), eq(agentRun.leaseOwner, owner));

  const claim = Effect.fn("RunStore.claim")(function* (
    owner: string,
    limit: number,
    lease: Duration.Duration,
    includeNative = true,
    held: readonly string[] = []
  ) {
    const at = yield* now;
    const until = yield* later(lease);
    const claimable = db
      .select({ id: agentRun.id })
      .from(agentRun)
      .where(
        and(
          eq(agentRun.watch, true),
          includeNative ? undefined : eq(agentRun.executor, "connected"),
          held.length === 0 ? undefined : notInArray(agentRun.id, [...held]),
          or(isNull(agentRun.leaseUntil), lte(agentRun.leaseUntil, at))
        )
      )
      .orderBy(asc(agentRun.updatedAt))
      .limit(limit)
      .for("update", { skipLocked: true });
    const claimed = yield* Effect.promise(() =>
      db
        .update(agentRun)
        .set({ leaseOwner: owner, leaseUntil: until })
        .where(inArray(agentRun.id, claimable))
        .returning()
    );
    return yield* sealed.open(SealedRuns, claimed);
  });

  const nextClaimable = (held: readonly string[], includeNative = true) =>
    Effect.flatMap(now, (at) =>
      Effect.promise(() =>
        db
          .select({
            due: sql<Date>`coalesce(${agentRun.leaseUntil}, ${at})`.mapWith(
              agentRun.leaseUntil
            ),
          })
          .from(agentRun)
          .where(
            and(
              eq(agentRun.watch, true),
              includeNative ? undefined : eq(agentRun.executor, "connected"),
              held.length === 0 ? undefined : notInArray(agentRun.id, [...held])
            )
          )
          .orderBy(sql`1`)
          .limit(1)
      )
    ).pipe(
      Effect.map((found) =>
        Option.flatMap(Arr.head(found), ({ due }) => Option.fromNullable(due))
      ),
      Effect.withSpan("RunStore.nextClaimable")
    );

  return {
    claim,
    nextClaimable,
    stop: (runId: string) =>
      patch(
        { watch: false, leaseUntil: null, leaseOwner: null },
        eq(agentRun.id, runId)
      ).pipe(Effect.withSpan("RunStore.stop")),
    wake: (runId: string) =>
      patch(
        { watch: true, leaseUntil: null, leaseOwner: null },
        and(
          eq(agentRun.id, runId),
          notInArray(agentRun.state, [...FINAL_STATES])
        )
      ).pipe(Effect.zipRight(runWake.nudge), Effect.withSpan("RunStore.wake")),
    renew: (runId: string, owner: string, lease: Duration.Duration) =>
      Effect.flatMap(later(lease), (until) =>
        patched({ leaseUntil: until }, owned(runId, owner))
      ).pipe(Effect.withSpan("RunStore.renew")),
    release: (runId: string, owner: string, watch: boolean) =>
      patch(
        { watch, leaseOwner: null, leaseUntil: null },
        owned(runId, owner)
      ).pipe(Effect.withSpan("RunStore.release")),
  };
};
