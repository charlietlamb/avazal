import { SealedRuns } from "@avazal/agents/repositories/sealed-rows";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { agentRun, trigger } from "@avazal/db/schema";
import { FINAL_STATES } from "@avazal/schema/agents/runs/events";
import {
  NativeProgress,
  type SlackResult,
} from "@avazal/schema/ambient/triggers/native-slack";
import {
  and,
  eq,
  exists,
  gt,
  isNull,
  lte,
  notInArray,
  or,
  sql,
} from "drizzle-orm";
import { Clock, Effect, Schema } from "effect";

const encodeProgress = Schema.encodeSync(NativeProgress);

export const makeNativeProgress = Effect.gen(function* () {
  const db = yield* Database;
  const sealed = yield* SealedTables;

  return Effect.fn("NativeSlack.persist")(function* (
    row: { readonly id: string; readonly organizationId: string },
    leaseOwner: string,
    progress: NativeProgress,
    options: {
      readonly result?: SlackResult;
      readonly requireRevision?: number;
    } = {}
  ) {
    const [encrypted] =
      options.result === undefined
        ? []
        : yield* sealed.seal(SealedRuns, [
            { ...row, nativeResult: options.result },
          ]);
    const at = new Date(yield* Clock.currentTimeMillis);
    const currentRule = db
      .select({ id: trigger.id })
      .from(trigger)
      .where(
        and(
          eq(trigger.id, sql`${agentRun.triggerId}`),
          eq(trigger.organizationId, row.organizationId),
          eq(trigger.enabled, true),
          or(isNull(trigger.pausedReason), lte(trigger.pausedUntil, at)),
          eq(trigger.revision, options.requireRevision ?? 0)
        )
      );
    const updated = yield* Effect.promise(() =>
      db
        .update(agentRun)
        .set({
          nativeProgress: encodeProgress(progress),
          updatedAt: at,
          ...(encrypted === undefined
            ? {}
            : {
                nativeResult: encrypted.nativeResult,
                model: options.result?.resolvedModel ?? null,
              }),
          ...(progress.delivery._tag === "RetryableFailure"
            ? {
                leaseUntil: progress.delivery.nextAttemptAt,
              }
            : {}),
        })
        .where(
          and(
            eq(agentRun.id, row.id),
            eq(agentRun.organizationId, row.organizationId),
            eq(agentRun.executor, "native"),
            eq(agentRun.leaseOwner, leaseOwner),
            gt(agentRun.leaseUntil, at),
            notInArray(agentRun.state, [...FINAL_STATES]),
            options.requireRevision === undefined
              ? undefined
              : exists(currentRule)
          )
        )
        .returning({ id: agentRun.id })
    );
    return updated.length === 1;
  });
});
