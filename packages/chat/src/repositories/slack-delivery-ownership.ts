import { advisoryXactLockQuery } from "@avazal/db/advisory-lock";
import { chatDelivery, nativeSlackInbox } from "@avazal/db/schema";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { and, eq, sql } from "drizzle-orm";
import {
  type ChatDelivery,
  chatDeliveryKey,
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

const ownershipLock = ({ workspaceId, deliveryId }: SlackDeliveryKey) =>
  advisoryXactLockQuery(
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
  await tx.execute(ownershipLock(key));
  if (await hasDelivery(tx, key.workspaceId, slackDelivery(key))) {
    return false;
  }
  return insertInboxDelivery(tx, key, receivedAt, payload, false);
};

export const claimDirectSlackDelivery = async (
  tx: Tx,
  key: SlackDeliveryKey,
  receivedAt: Date
) => {
  const { workspaceId, deliveryId } = key;
  const received = receivedAt.toISOString();
  const result = await tx.execute(sql`
    with ownership_lock as materialized (${ownershipLock(key)}),
    receipt as (
      insert into ${chatDelivery} (provider, delivery_id, received_at)
      select 'slack', ${chatDeliveryKey(workspaceId, deliveryId)}, ${received}::timestamptz
      from ownership_lock
      on conflict do nothing
      returning 1
    )
    insert into ${nativeSlackInbox} (workspace_id, delivery_id, received_at, legacy_owned)
    select ${workspaceId}, ${deliveryId}, ${received}::timestamptz, true
    from receipt
    on conflict do nothing
    returning 1
  `);
  return result.rows.length > 0;
};

export const commitQueuedSlackDelivery = async (
  tx: Tx,
  key: SlackDeliveryKey,
  receivedAt: Date
) => {
  await tx.execute(ownershipLock(key));
  const existing = await slackInboxDelivery(tx, key);
  if (existing !== undefined) {
    return existing.legacyOwned;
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
    await tx.execute(ownershipLock(key));
    return (
      (await slackInboxDelivery(tx, key)) === undefined &&
      (await claimDelivery(tx, workspaceId, delivery, receivedAt))
    );
  });
};
