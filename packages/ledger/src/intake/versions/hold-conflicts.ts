import { sql } from "drizzle-orm";
import type { LedgerTx } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { backedOnlyByBatches } from "./batch-backing";

export interface Conflict {
  readonly deliveryId: string;
  readonly logicalId: string;
}

export const holdConflicts = async (
  tx: LedgerTx,
  orgId: string,
  conflicts: readonly Conflict[]
) => {
  if (conflicts.length === 0) {
    return;
  }
  await tx.execute(sql`
    update ledger.deliveries l set state = 'held', lease_until = null, lease_token = null
    from unnest(${textArray(conflicts.map((row) => row.deliveryId))}, ${textArray(conflicts.map((row) => row.logicalId))}) as n(delivery_id, logical_id)
    join ledger.current_versions c on c.logical_id = n.logical_id
    where l.org_id = ${orgId} and l.id = n.delivery_id and l.batch_id is null
      and c.org_id = ${orgId} and c.until_seq is null and ${backedOnlyByBatches}`);
};
