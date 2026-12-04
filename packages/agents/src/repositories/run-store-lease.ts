import { agentRun } from "@avazal/db/schema";
import { FINAL_STATES } from "@avazal/harnesses/schema/run-state";
import type { RunWake } from "@avazal/triggers/runs/run-wake";
import {
  and,
  asc,
  eq,
  inArray,
  isNull,
  lt,
  notInArray,
  or,
  sql,
} from "drizzle-orm";
import { Array as Arr, type Duration, Effect, Option } from "effect";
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
    lease: Duration.Duration
  ) {
    const at = yield* now;
    const until = yield* later(lease);
    const claimable = db
      .select({ id: agentRun.id })
      .from(agentRun)
      .where(
        and(
          eq(agentRun.watch, true),
          or(isNull(agentRun.leaseUntil), lt(agentRun.leaseUntil, at))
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

  const nextClaimable = (held: readonly string[]) =>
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
