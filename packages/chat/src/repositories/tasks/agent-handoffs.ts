import type { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import type { Database } from "@avazal/db/client";
import { workItem, workItemAgentClaim } from "@avazal/db/schema";
import type {
  AgentConnectionId,
  AgentRunId,
} from "@avazal/schema/agents/runs/ids";
import type { Member } from "@avazal/schema/principal";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { Clock, Effect } from "effect";
import { AgentClaimRows } from "../sealing/sealed-tables";

const claim = workItemAgentClaim;
const queued = and(
  isNull(claim.endedAt),
  eq(claim.handoffMode, "inform"),
  isNull(claim.informedAt)
);

export const makeAgentHandoffs = (
  db: typeof Database.Service,
  sealed: typeof SealedTables.Service
) => ({
  queued: Effect.fn("AgentHandoffs.queued")(function* (
    member: Member,
    connectionId: AgentConnectionId,
    targetId: string,
    captainId: string
  ) {
    const rows = yield* Effect.promise(() =>
      db
        .select({
          id: claim.id,
          organizationId: claim.organizationId,
          instructions: claim.instructions,
          conversationId: claim.conversationId,
          fileId: workItem.sourceListId,
          itemId: workItem.sourceRowId,
          workspaceId: workItem.sourceWorkspaceId,
        })
        .from(claim)
        .innerJoin(
          workItem,
          and(
            eq(workItem.id, claim.workItemId),
            eq(workItem.organizationId, claim.organizationId)
          )
        )
        .where(
          and(
            queued,
            isNull(claim.deliveryRunId),
            eq(claim.organizationId, member.organizationId),
            eq(claim.viaUserId, member.userId),
            isNull(workItem.archivedAt),
            sql`${claim.agent} @> ${JSON.stringify({ _tag: "Captain", connectionId, captainId })}::jsonb`,
            sql`${claim.target}->>'id' = ${targetId}`
          )
        )
        .orderBy(asc(claim.createdAt), asc(claim.id))
    );
    return yield* sealed.open(AgentClaimRows, rows);
  }),
  reserve: Effect.fn("AgentHandoffs.reserve")(function* (
    organizationId: string,
    ids: string[],
    runId: AgentRunId
  ) {
    if (ids.length === 0) {
      return [];
    }
    return yield* Effect.promise(() =>
      db
        .update(claim)
        .set({ deliveryRunId: runId })
        .where(
          and(
            queued,
            isNull(claim.deliveryRunId),
            eq(claim.organizationId, organizationId),
            inArray(claim.id, ids)
          )
        )
        .returning({ id: claim.id })
    );
  }),
  settle: Effect.fn("AgentHandoffs.settle")(function* (
    organizationId: string,
    runId: AgentRunId,
    outcome: "delivered" | "not-accepted"
  ) {
    const update =
      outcome === "delivered"
        ? { informedAt: new Date(yield* Clock.currentTimeMillis) }
        : { deliveryRunId: null };
    yield* Effect.promise(() =>
      db
        .update(claim)
        .set(update)
        .where(
          and(
            eq(claim.organizationId, organizationId),
            eq(claim.deliveryRunId, runId),
            isNull(claim.informedAt)
          )
        )
    );
  }),
});
