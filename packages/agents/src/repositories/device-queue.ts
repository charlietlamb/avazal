import { Database } from "@avazal/db/client";
import { agentRun, agentRunEvent } from "@avazal/db/schema";
import { and, asc, eq, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { Clock, Effect, Option } from "effect";

const CLAIM_GRACE = 120_000;

export const makeDeviceQueue = Effect.gen(function* () {
  const db = yield* Database;
  return {
    claim: (deviceId: string, organizationId: string) =>
      Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        const claimable = and(
          eq(agentRun.organizationId, organizationId),
          eq(agentRun.deviceId, deviceId),
          or(
            and(eq(agentRun.state, "queued"), isNull(agentRun.externalId)),
            and(
              inArray(agentRun.state, ["queued", "working"]),
              eq(agentRun.externalId, agentRun.id),
              eq(agentRun.leaseOwner, deviceId),
              lte(agentRun.leaseUntil, new Date(now))
            )
          )
        );
        return yield* Effect.promise(() =>
          db.transaction(async (tx) => {
            const [candidate] = await tx
              .select({ id: agentRun.id })
              .from(agentRun)
              .where(
                and(
                  claimable,
                  sql`exists (select 1 from ${agentRunEvent} where ${agentRunEvent.runId} = ${agentRun.id} and ${agentRunEvent.key} = 'prompt')`
                )
              )
              .orderBy(asc(agentRun.createdAt), asc(agentRun.id))
              .limit(1)
              .for("update", { skipLocked: true });
            if (candidate === undefined) {
              return Option.none();
            }
            const [row] = await tx
              .update(agentRun)
              .set({
                externalId: sql`${agentRun.id}`,
                leaseOwner: deviceId,
                leaseUntil: new Date(now + CLAIM_GRACE),
              })
              .where(eq(agentRun.id, candidate.id))
              .returning({ id: agentRun.id });
            return Option.fromNullable(row?.id);
          })
        );
      }).pipe(Effect.withSpan("Devices.claim")),
    acknowledge: (organizationId: string, deviceId: string, runId: string) =>
      Effect.promise(() =>
        db
          .update(agentRun)
          .set({ leaseOwner: null, leaseUntil: null })
          .where(
            and(
              eq(agentRun.organizationId, organizationId),
              eq(agentRun.deviceId, deviceId),
              eq(agentRun.id, runId),
              eq(agentRun.externalId, agentRun.id),
              eq(agentRun.leaseOwner, deviceId)
            )
          )
      ).pipe(Effect.asVoid, Effect.withSpan("Devices.acknowledge")),
  };
});
