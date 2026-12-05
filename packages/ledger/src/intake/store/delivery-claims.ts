import { sql } from "drizzle-orm";
import { Schema } from "effect";
import { exhausted, reclaimable } from "../../db/lease-sql";
import { OrganizationId, SourceId } from "../../schema/ids";
import { Mapping } from "../../sources/generic/mapping";
import { Instant } from "../../store/event-columns";
import type { LedgerDb, LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { rowsOf } from "../../store/store-call";
import type { DeliveryReason } from "../delivery";
import { batchQuarantined } from "../versions/batch-backing";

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
      and split_part(d.key_scope, ':', 4) = t.target),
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
    with claimed as (
    update ledger.deliveries d
    set state = 'leased', lease_until = ${lease.until}, lease_token = ${lease.token}, attempts = d.attempts + 1
    where (d.org_id, d.id) in (
      select org_id, id from ledger.deliveries
      where ${reclaimable(lease.now, lease.maxAttempts)}
      order by received_at, id limit ${limit}
      for update skip locked
    )
    returning d.org_id, d.id, d.source_id, d.batch_id, d.replay_of, d.key_scope, d.payload, d.received_at, ${currentGeneration} as current,
      (select b.mapping from ledger.batches b where b.org_id = d.org_id and b.id = d.batch_id) as batch_mapping
    )
    select * from claimed order by received_at, id`);
  return rowsOf(ClaimedRow)(rows);
};

export interface Finished {
  readonly eventIds: readonly string[];
  readonly reason: DeliveryReason | undefined;
  readonly state: "done" | "failed";
}

export const finishDelivery = (
  db: LedgerReader,
  row: { readonly org_id: string; readonly id: string },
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

export const readSlots = async (
  db: LedgerReader,
  orgId: string,
  id: string
) => {
  const { rows } = await db.execute(
    sql`select distinct on (e.slot) e.slot, e.logical_id
      from ledger.deliveries d
      join ledger.delivery_events e on e.org_id = d.org_id and e.delivery_id = d.id
      left join ledger.batches b on b.org_id = d.org_id and b.source_id = d.source_id and b.id = d.batch_id
      where d.org_id = ${orgId} and (d.id = ${id} or d.replay_of = ${id})
        and not ${batchQuarantined(sql`d.org_id`, sql`d.source_id`, sql`d.batch_id`)}
      order by e.slot, b.created_at desc nulls last, b.id desc`
  );
  return new Map(
    rowsOf(Schema.Struct({ slot: Schema.String, logical_id: Schema.String }))(
      rows
    ).map((row) => [row.slot, row.logical_id])
  );
};
