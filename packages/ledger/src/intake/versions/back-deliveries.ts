import { sql } from "drizzle-orm";
import type { LedgerTx } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";

export interface Backing {
  readonly deliveryId: string;
  readonly eventId: string;
}

export const backDeliveries = async (
  tx: LedgerTx,
  orgId: string,
  backings: readonly Backing[]
) => {
  if (backings.length === 0) {
    return;
  }
  await tx.execute(sql`
    insert into ledger.version_backing (org_id, event_id, delivery_id)
    select distinct ${orgId}, n.event_id, n.delivery_id
    from unnest(${textArray(backings.map((row) => row.eventId))}, ${textArray(backings.map((row) => row.deliveryId))}) as n(event_id, delivery_id)
    on conflict do nothing`);
};
