import { sql } from "drizzle-orm";
import { Schema } from "effect";
import type { LedgerTx } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { rowsOf } from "../../store/store-call";

const IdRow = Schema.Struct({ id: Schema.String });

export const missingEvents = async (
  tx: LedgerTx,
  orgId: string,
  ids: readonly string[]
) => {
  const wanted = [...new Set(ids)];
  if (wanted.length === 0) {
    return new Set<string>();
  }
  const { rows } = await tx.execute(
    sql`select id from ledger.events where org_id = ${orgId} and id = any(${textArray(wanted)})`
  );
  const known = new Set(rowsOf(IdRow)(rows).map((row) => row.id));
  return new Set(wanted.filter((id) => !known.has(id)));
};
