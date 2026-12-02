import { advisoryXactLock } from "@avazal/db/advisory-lock";
import { nativeSlackInbox } from "@avazal/db/schema";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { and, eq } from "drizzle-orm";
import {
  type ChatDelivery,
  claimDelivery,
  hasDelivery,
} from "./chat-deliveries";
import type { Db, Tx } from "./db/tx";

interface SlackDeliveryKey {
  readonly deliveryId: string;
  readonly workspaceId: ChatWorkspaceId;
}

const slackDelivery = ({ deliveryId }: SlackDeliveryKey) => ({
  provider: "slack",
  deliveryId,
});

const lock = (tx: Tx, { workspaceId, deliveryId }: SlackDeliveryKey) =>
  advisoryXactLock(
    tx,
    JSON.stringify(["chat-delivery", "slack", workspaceId, deliveryId]),
    "hashtextextended"
  );

export const slackInboxDelivery = async (
  db: Db | Tx,
  { workspaceId, deliveryId }: SlackDeliveryKey
) => {
  const [row] = await db
    .select({ legacyOwned: nativeSlackInbox.legacyOwned })
    .from(nativeSlackInbox)
    .where(
      and(
        eq(nativeSlackInbox.workspaceId, workspaceId),
        eq(nativeSlackInbox.deliveryId, deliveryId)
      )
    );
  return row;
};

const insertInboxDelivery = async (
  tx: Tx,
  key: SlackDeliveryKey,
  receivedAt: Date,
  payload: Uint8Array | null,
  legacyOwned: boolean
) => {
  const rows = await tx
    .insert(nativeSlackInbox)
    .values({
      ...key,
      receivedAt,
      availableAt: payload === null ? null : receivedAt,
      payload,
      legacyOwned,
    })
    .onConflictDoNothing()
    .returning({ deliveryId: nativeSlackInbox.deliveryId });
  return rows.length > 0;
};

export const acceptSlackInboxDelivery = async (
  tx: Tx,
  key: SlackDeliveryKey,
  receivedAt: Date,
  payload: Uint8Array
) => {
  await lock(tx, key);
  if (await hasDelivery(tx, key.workspaceId, slackDelivery(key))) {
    return false;
  }
  return insertInboxDelivery(tx, key, receivedAt, payload, false);
};

export const commitLegacySlackDelivery = async (
  tx: Tx,
  key: SlackDeliveryKey,
  receivedAt: Date,
  mode: "direct" | "queued"
) => {
  await lock(tx, key);
  const existing = await slackInboxDelivery(tx, key);
  if (existing !== undefined) {
    return mode === "queued" && existing.legacyOwned;
  }
  if (
    mode === "direct" &&
    !(await claimDelivery(tx, key.workspaceId, slackDelivery(key), receivedAt))
  ) {
    return false;
  }
  return insertInboxDelivery(tx, key, receivedAt, null, true);
};

export const reserveQueuedDelivery = (
  db: Db,
  workspaceId: ChatWorkspaceId,
  delivery: ChatDelivery,
  receivedAt: Date
) => {
  if (delivery.provider !== "slack") {
    return claimDelivery(db, workspaceId, delivery, receivedAt);
  }
  return db.transaction(async (tx) => {
    const key = { workspaceId, deliveryId: delivery.deliveryId };
    await lock(tx, key);
    return (
      (await slackInboxDelivery(tx, key)) === undefined &&
      (await claimDelivery(tx, workspaceId, delivery, receivedAt))
    );
  });
};
