import { sql } from "drizzle-orm";
import type { Mapping } from "../../sources/generic/mapping";
import type { LedgerDb } from "../../store/ledger-db";
import { DELIVERY_CHANNEL } from "./delivery-repository";

const UNMAPPED = "unmapped";

export interface Remap {
  readonly at: Date;
  readonly batchId: string;
  readonly mapping: Mapping | undefined;
  readonly orgId: string;
  readonly sourceId: string;
}

export const remapSource = (db: LedgerDb, remap: Remap) =>
  db.transaction(async (tx) => {
    const { orgId, sourceId, batchId, at } = remap;
    const mapping = sql`${remap.mapping === undefined ? null : JSON.stringify(remap.mapping)}::jsonb`;
    const { rows } = await tx.execute(sql`
      update ledger.sources set mapping = ${mapping}
      where org_id = ${orgId} and id = ${sourceId} returning id`);
    if (rows.length === 0) {
      return false;
    }
    await tx.execute(sql`
      insert into ledger.batches (org_id, id, source_id, kind, mapping_version, mapping, created_at)
      values (${orgId}, ${batchId}, ${sourceId}, 'replay', ${remap.mapping?.version ?? UNMAPPED}, ${mapping}, ${at})`);
    await tx.execute(sql`
      insert into ledger.deliveries (org_id, id, source_id, batch_id, replay_of, key_scope, generation, payload, received_at)
      select org_id, 'dlv_' || substr(md5(${batchId} || id), 1, 26), source_id, ${batchId}, id, key_scope, generation, payload, received_at
      from ledger.deliveries
      where org_id = ${orgId} and source_id = ${sourceId} and replay_of is null and payload is not null`);
    await tx.execute(sql`select pg_notify(${DELIVERY_CHANNEL}, ${orgId})`);
    return true;
  });
