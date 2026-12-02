import { chatDelivery } from "@avazal/db/schema";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { and, eq } from "drizzle-orm";
import type { Db, Tx } from "./db/tx";

export interface ChatDelivery {
  readonly deliveryId: string;
  readonly provider: string;
}

export const chatDeliveryKey = (
  workspaceId: ChatWorkspaceId,
  deliveryId: string
) => `${workspaceId}:${deliveryId}`;

const deliveryMatches = (
  workspaceId: ChatWorkspaceId,
  delivery: ChatDelivery
) =>
  and(
    eq(chatDelivery.provider, delivery.provider),
    eq(
      chatDelivery.deliveryId,
      chatDeliveryKey(workspaceId, delivery.deliveryId)
    )
  );

export const hasDelivery = async (
  db: Db | Tx,
  workspaceId: ChatWorkspaceId,
  delivery: ChatDelivery
) => {
  const [row] = await db
    .select({ deliveryId: chatDelivery.deliveryId })
    .from(chatDelivery)
    .where(deliveryMatches(workspaceId, delivery));
  return row !== undefined;
};

export const claimDelivery = async (
  db: Db | Tx,
  workspaceId: ChatWorkspaceId,
  delivery: ChatDelivery,
  receivedAt: Date
) => {
  const claimed = await db
    .insert(chatDelivery)
    .values({
      provider: delivery.provider,
      deliveryId: chatDeliveryKey(workspaceId, delivery.deliveryId),
      receivedAt,
    })
    .onConflictDoNothing()
    .returning({ deliveryId: chatDelivery.deliveryId });
  return claimed.length > 0;
};

export const releaseDelivery = (
  db: Db,
  workspaceId: ChatWorkspaceId,
  delivery: ChatDelivery
) => db.delete(chatDelivery).where(deliveryMatches(workspaceId, delivery));
