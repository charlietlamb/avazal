import type { Database } from "@avazal/db/client";
import {
  chatDelivery,
  chatEvent,
  chatMessage,
  chatOperation,
  chatReactionRemoval,
  chatWorkspace,
} from "@avazal/db/schema";
import { OPERATION_RETENTION_MS } from "@avazal/schema/chat/operations/operation-result";
import { and, eq, exists, isNotNull, lt, sql } from "drizzle-orm";
import { Duration } from "effect";

const EVENTS_KEPT = Duration.days(7);
const DELIVERIES_KEPT = Duration.hours(25);
const REACTION_REMOVALS_KEPT = Duration.days(3);

export interface Pruned {
  readonly deliveries: number;
  readonly events: number;
  readonly messages: number;
  readonly operations: number;
  readonly reactionRemovals: number;
}

const before = (now: number, kept: Duration.Duration) =>
  new Date(now - Duration.toMillis(kept));

export const pruneExpired = async (
  db: typeof Database.Service,
  now: number
): Promise<Pruned> => {
  const operations = await db
    .delete(chatOperation)
    .where(lt(chatOperation.createdAt, new Date(now - OPERATION_RETENTION_MS)))
    .returning({ id: chatOperation.operationId });
  const events = await db
    .delete(chatEvent)
    .where(lt(chatEvent.createdAt, before(now, EVENTS_KEPT)))
    .returning({ seq: chatEvent.seq });
  const deliveries = await db
    .delete(chatDelivery)
    .where(lt(chatDelivery.receivedAt, before(now, DELIVERIES_KEPT)))
    .returning({ id: chatDelivery.deliveryId });
  const reactionRemovals = await db
    .delete(chatReactionRemoval)
    .where(
      lt(chatReactionRemoval.removedAt, before(now, REACTION_REMOVALS_KEPT))
    )
    .returning({ emoji: chatReactionRemoval.emoji });
  const expired = await db
    .delete(chatMessage)
    .where(
      exists(
        db
          .select({ one: sql`1` })
          .from(chatWorkspace)
          .where(
            and(
              eq(chatWorkspace.id, chatMessage.workspaceId),
              isNotNull(chatWorkspace.retentionDays),
              sql`${chatMessage.sentAt} < ${new Date(now)}::timestamptz - ${chatWorkspace.retentionDays} * interval '1 day'`
            )
          )
      )
    )
    .returning({ id: chatMessage.externalId });
  return {
    operations: operations.length,
    events: events.length,
    deliveries: deliveries.length,
    messages: expired.length,
    reactionRemovals: reactionRemovals.length,
  };
};
