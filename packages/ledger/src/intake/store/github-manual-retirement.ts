import { sql } from "drizzle-orm";
import type { LedgerTx } from "../../store/ledger-db";
import { NEXT_SEQ, takenSeq } from "../../store/visibility-seq";

export const retireManualGithub = async (
  tx: LedgerTx,
  orgId: string,
  sourceId: string,
  at: Date,
  name: string | undefined
) => {
  const { rows } = await tx.execute(sql`
    update ledger.sources
    set enabled = false, retired_at = ${at}, generation = generation + 1,
      name = coalesce(${name ?? null}, name), visibility_seq = ${NEXT_SEQ}
    where org_id = ${orgId} and id = ${sourceId} and kind = 'github' and retired_at is null
    returning visibility_seq::text as seq`);
  if (rows.length > 0) {
    await tx.execute(sql`
      update ledger.deliveries
      set state = 'failed', reason = 'stale_generation', payload = null,
        lease_token = null, lease_until = null
      where org_id = ${orgId} and source_id = ${sourceId} and state in ('pending', 'leased', 'held')`);
  }
  return { seq: takenSeq(rows), result: true };
};
