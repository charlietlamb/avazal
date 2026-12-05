import { sql } from "drizzle-orm";
import { Schema } from "effect";
import type { LedgerTx } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { rowsOf } from "../../store/store-call";
import {
  DeliveryId,
  type DoorResult,
  type DropReason,
  type NewDelivery,
} from "../delivery";

export const DELIVERY_CHANNEL = "ledger_deliveries";

const Gate = Schema.Struct({
  enabled: Schema.Boolean,
  generation: Schema.Number,
  state: Schema.NullOr(Schema.String),
  target_generation: Schema.NullOr(Schema.Number),
});

const SourceGate = Gate.pick("enabled", "generation");
const TargetGate = Gate.pick("state", "target_generation");

const lockGate = async (tx: LedgerTx, orgId: string, delivery: NewDelivery) => {
  await tx.execute(sql`set local lock_timeout = '1s'`);
  const { rows } = await tx.execute(sql`
    select enabled, generation from ledger.sources
    where org_id = ${orgId} and id = ${delivery.sourceId}
    for share`);
  const source = rowsOf(SourceGate)(rows)[0];
  if (source === undefined) {
    return;
  }
  const { rows: targets } = await tx.execute(sql`
    select state, generation as target_generation from ledger.source_targets
    where org_id = ${orgId} and source_id = ${delivery.sourceId} and target = ${delivery.target ?? null}
    for share`);
  const target = rowsOf(TargetGate)(targets)[0];
  return {
    ...source,
    state: target?.state ?? null,
    target_generation: target?.target_generation ?? null,
  };
};

const isErased = async (
  tx: LedgerTx,
  orgId: string,
  delivery: NewDelivery,
  gate: typeof Gate.Type
) => {
  const { rows } = await tx.execute(sql`
    select 1 from ledger.erasures x
    where x.org_id = ${orgId} and x.source_id = ${delivery.sourceId} and (
      (x.scope = 'source' and x.generation = ${gate.generation})
      or (x.scope = 'channel' and x.key = ${delivery.target ?? null} and x.generation = ${gate.target_generation})
      or (x.scope = 'message' and x.key = any(${textArray(delivery.messageKeys ?? [])}))
    ) limit 1`);
  return rows.length > 0;
};

const dropReason = (
  delivery: NewDelivery,
  gate: typeof Gate.Type | undefined
): DropReason | undefined => {
  if (gate === undefined || !gate.enabled) {
    return "source_disabled";
  }
  if (delivery.target !== undefined && gate.state !== "recording") {
    return "unchosen";
  }
  if (
    delivery.targetGeneration !== undefined &&
    delivery.targetGeneration !== gate.target_generation
  ) {
    return "stale_generation";
  }
  return;
};

export interface Insertable {
  readonly dedupeSince: Date;
  readonly deliveryId: string;
  readonly keyScope: string;
  readonly payload: Uint8Array;
  readonly receivedAt: Date;
}

const claimKey = async (
  tx: LedgerTx,
  orgId: string,
  delivery: NewDelivery,
  row: Insertable
) => {
  const { rows } = await tx.execute(sql`
    insert into ledger.dedupe as d (org_id, source_id, key, delivery_id, seen_at)
    values (${orgId}, ${delivery.sourceId}, ${delivery.deliveryKey}, ${row.deliveryId}, ${row.receivedAt})
    on conflict (org_id, source_id, key) do update
      set delivery_id = excluded.delivery_id, seen_at = excluded.seen_at
      where d.seen_at < ${row.dedupeSince}
    returning delivery_id`);
  if (rows.length > 0) {
    return;
  }
  const { rows: seen } = await tx.execute(
    sql`select delivery_id from ledger.dedupe where org_id = ${orgId} and source_id = ${delivery.sourceId} and key = ${delivery.deliveryKey}`
  );
  return rowsOf(Schema.Struct({ delivery_id: Schema.String }))(seen)[0]
    ?.delivery_id;
};

export const insertDelivery = async (
  tx: LedgerTx,
  orgId: string,
  delivery: NewDelivery,
  row: Insertable
): Promise<DoorResult> => {
  const gate = await lockGate(tx, orgId, delivery);
  const dropped = dropReason(delivery, gate);
  if (dropped !== undefined || gate === undefined) {
    return { _tag: "dropped", reason: dropped ?? "source_disabled" };
  }
  if (await isErased(tx, orgId, delivery, gate)) {
    return { _tag: "dropped", reason: "erased" };
  }
  const seen = await claimKey(tx, orgId, delivery, row);
  if (seen !== undefined) {
    return { _tag: "duplicate", deliveryId: DeliveryId.make(seen) };
  }
  await tx.execute(sql`
    insert into ledger.deliveries (org_id, id, source_id, batch_id, key_scope, generation, payload, message_keys, received_at)
    values (${orgId}, ${row.deliveryId}, ${delivery.sourceId}, ${delivery.batchId ?? null}, ${row.keyScope},
      ${delivery.target === undefined ? gate.generation : gate.target_generation}, ${row.payload}, ${delivery.messageKeys === undefined ? null : textArray(delivery.messageKeys)}, ${row.receivedAt})`);
  await tx.execute(sql`select pg_notify(${DELIVERY_CHANNEL}, ${orgId})`);
  return { _tag: "accepted", deliveryId: DeliveryId.make(row.deliveryId) };
};
