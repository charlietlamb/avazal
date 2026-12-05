import { sql } from "drizzle-orm";
import type { LedgerTx } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { backedOnlyByBatches } from "./batch-backing";

export interface Conflict {
  readonly deliveryId: string;
  readonly leaseToken: string;
  readonly logicalId: string;
}

export const holdConflicts = async (
  tx: LedgerTx,
  orgId: string,
  sourceId: string,
  conflicts: readonly Conflict[]
) => {
  if (conflicts.length === 0) {
    return;
  }
  await tx.execute(sql`
    with due as (
      select n.delivery_id, n.lease_token, n.logical_id
      from unnest(${textArray(conflicts.map((row) => row.deliveryId))}, ${textArray(conflicts.map((row) => row.leaseToken))}, ${textArray(conflicts.map((row) => row.logicalId))}) as n(delivery_id, lease_token, logical_id)
      join ledger.current_versions c on c.logical_id = n.logical_id
      where c.org_id = ${orgId} and c.until_seq is null and ${backedOnlyByBatches}
    ),
    held as (
      update ledger.deliveries l set state = 'held', lease_until = null, lease_token = null
      where l.org_id = ${orgId} and l.source_id = ${sourceId} and l.batch_id is null
        and l.state = 'leased'
        and exists (select 1 from due where due.delivery_id = l.id and due.lease_token = l.lease_token)
      returning l.id
    )
    insert into ledger.delivery_events (org_id, delivery_id, slot, logical_id)
    select ${orgId}, due.delivery_id, 'held:' || due.logical_id, due.logical_id
    from due join held on held.id = due.delivery_id
    on conflict do nothing`);
};
