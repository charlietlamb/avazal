import { sql } from "drizzle-orm";
import { Schema } from "effect";
import type { RejectReason } from "../../schema/events-write";
import type { DeliveryLease } from "../../store/append-request";
import type { LedgerTx } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { rowsOf } from "../../store/store-call";
import { batchQuarantined } from "./batch-backing";

const Fence = Schema.Struct({
  id: Schema.String,
  owned: Schema.Boolean,
  quarantined: Schema.Boolean,
});

export const fenceDeliveries = async (
  tx: LedgerTx,
  orgId: string,
  leases: readonly DeliveryLease[]
) => {
  const refusals = new Map<string, RejectReason>();
  if (leases.length === 0) {
    return refusals;
  }
  const { rows } = await tx.execute(sql`
    select d.id, coalesce(d.state = 'leased' and d.lease_token = n.token, false) as owned,
      ${batchQuarantined(sql`d.org_id`, sql`d.source_id`, sql`d.batch_id`)} as quarantined
    from unnest(${textArray(leases.map((lease) => lease.id))}, ${textArray(leases.map((lease) => lease.token))}) as n(id, token)
    join ledger.deliveries d on d.org_id = ${orgId} and d.id = n.id
    order by d.id
    for update of d`);
  const fences = new Map(rowsOf(Fence)(rows).map((row) => [row.id, row]));
  for (const { id } of leases) {
    const fence = fences.get(id);
    if (fence === undefined || !fence.owned) {
      refusals.set(id, "lease_lost");
    } else if (fence.quarantined) {
      refusals.set(id, "quarantined");
    }
  }
  return refusals;
};
