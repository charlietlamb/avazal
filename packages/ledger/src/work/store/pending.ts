import type { LedgerTx } from "../../store/ledger-db";
import { PendingRow, pendingQuery } from "../../store/work-repository";
import { txRows } from "./tx-rows";

export const pendingJudgements = async (
  tx: LedgerTx,
  orgId: string,
  subjects: readonly string[]
) => {
  const [row] = await txRows(tx, PendingRow, pendingQuery(orgId, subjects));
  return row?.pending ?? 0;
};
