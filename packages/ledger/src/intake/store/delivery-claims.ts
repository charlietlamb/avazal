import { sql } from "drizzle-orm";
import { Schema } from "effect";
import { exhausted, reclaimable } from "../../db/lease-sql";
import { OrganizationId, SourceId } from "../../schema/ids";
import { Mapping } from "../../sources/generic/mapping";
import { Instant } from "../../store/event-columns";
import type { LedgerDb } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { rowsOf } from "../../store/store-call";
import type { DeliveryReason } from "../delivery";

export const ClaimedRow = Schema.Struct({
  org_id: OrganizationId,
  id: Schema.String,
  source_id: SourceId,
  batch_id: Schema.NullOr(Schema.String),
  replay_of: Schema.NullOr(Schema.String),
  batch_mapping: Schema.NullOr(Mapping),
  key_scope: Schema.String,
  payload: Schema.NullOr(Schema.Uint8ArrayFromSelf),
  received_at: Schema.Union(Schema.DateFromSelf, Instant),
  current: Schema.Boolean,
});
export type ClaimedRow = typeof ClaimedRow.Type;

export interface Lease {
  readonly maxAttempts: number;
  readonly now: Date;
  readonly token: string;
  readonly until: Date;
}

const currentGeneration = sql`d.generation is not distinct from coalesce(
  (select t.generation from ledger.source_targets t
    where t.org_id = d.org_id and t.source_id = d.source_id
      and d.key_scope = 'ledger:' || d.org_id || ':' || d.source_id || ':' || t.target),
  (select s.generation from ledger.sources s where s.org_id = d.org_id and s.id = d.source_id))`;

export const claimDeliveries = async (
  db: LedgerDb,
  limit: number,
  lease: Lease
) => {
  await db.execute(sql`
    update ledger.deliveries
    set state = 'failed', reason = 'attempts', lease_until = null, lease_token = null
    where ${exhausted(lease.now, lease.maxAttempts)}`);
  const { rows } = await db.execute(sql`
    update ledger.deliveries d
    set state = 'leased', lease_until = ${lease.until}, lease_token = ${lease.token}, attempts = d.attempts + 1
    where (d.org_id, d.id) in (
      select org_id, id from ledger.deliveries
      where ${reclaimable(lease.now, lease.maxAttempts)}
      order by received_at limit ${limit}
      for update skip locked
    )
    returning d.org_id, d.id, d.source_id, d.batch_id, d.replay_of, d.key_scope, d.payload, d.received_at, ${currentGeneration} as current,
      (select b.mapping from ledger.batches b where b.org_id = d.org_id and b.id = d.batch_id) as batch_mapping`);
  return rowsOf(ClaimedRow)(rows);
};

export interface Finished {
  readonly eventIds: readonly string[];
  readonly reason: DeliveryReason | undefined;
  readonly state: "done" | "failed";
}

export const finishDelivery = (
  db: LedgerDb,
  row: ClaimedRow,
  token: string,
  finished: Finished
) =>
  db.execute(sql`
    update ledger.deliveries
    set state = ${finished.state}, reason = ${finished.reason ?? null},
      event_ids = ${textArray(finished.eventIds)}, lease_until = null, lease_token = null
    where org_id = ${row.org_id} and id = ${row.id} and lease_token = ${token}`);

export const deferDelivery = (
  db: LedgerDb,
  row: ClaimedRow,
  token: string,
  until: Date
) =>
  db.execute(sql`
    update ledger.deliveries
    set lease_until = ${until}, lease_token = null, attempts = attempts - 1
    where org_id = ${row.org_id} and id = ${row.id} and lease_token = ${token}`);

export const readSlots = async (db: LedgerDb, orgId: string, id: string) => {
  const { rows } = await db.execute(
    sql`select slot, logical_id from ledger.delivery_events where org_id = ${orgId} and delivery_id = ${id}`
  );
  return new Map(
    rowsOf(Schema.Struct({ slot: Schema.String, logical_id: Schema.String }))(
      rows
    ).map((row) => [row.slot, row.logical_id])
  );
};

export interface Output {
  readonly eventId: string;
  readonly logicalId: string;
  readonly slot: string;
}

export const recordOutputs = async (
  db: LedgerDb,
  orgId: string,
  deliveryId: string,
  outputs: readonly Output[],
  at: Date
) =>
  outputs.length === 0
    ? Promise.resolve()
    : db.transaction(async (tx) => {
        const { rows: held } = await tx.execute(sql`
          select 1 from ledger.sources s
          join ledger.deliveries d on d.org_id = s.org_id and d.source_id = s.id
          where d.org_id = ${orgId} and d.id = ${deliveryId}
          for share of s`);
        if (held.length === 0) {
          return;
        }
        const slots = textArray(outputs.map((output) => output.slot));
        const logical = textArray(outputs.map((output) => output.logicalId));
        const events = textArray(outputs.map((output) => output.eventId));
        await tx.execute(sql`
          insert into ledger.delivery_events (org_id, delivery_id, slot, logical_id)
          select ${orgId}, ${deliveryId}, s, l from unnest(${slots}, ${logical}) as o(s, l)
          on conflict do nothing`);
        await tx.execute(sql`
          insert into ledger.match_queue (org_id, event_id, due_at)
          select distinct ${orgId}, e, ${at}::timestamptz from unnest(${events}) as o(e)
          on conflict do nothing`);
      });
