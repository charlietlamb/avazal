import { sql } from "drizzle-orm";
import { Schema } from "effect";
import type { LedgerTx } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { txRows } from "./tx-rows";

const Pending = Schema.Struct({ pending: Schema.Number });

export const pendingJudgements = async (
  tx: LedgerTx,
  orgId: string,
  subjects: readonly string[]
) => {
  const [row] = await txRows(
    tx,
    Pending,
    sql`select count(*)::int as pending from ledger.link_jobs j
      where j.org_id = ${orgId} and j.root = any(${textArray(subjects)}) and j.state in ('pending', 'leased')`
  );
  return row?.pending ?? 0;
};
