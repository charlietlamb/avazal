import { sql } from "drizzle-orm";
import { Schema } from "effect";
import type { LedgerReader } from "../../store/ledger-db";
import { rowsOf } from "../../store/store-call";

const Cursor = Schema.Struct({ seq: Schema.NumberFromString });

export const askedSeq = async (db: LedgerReader, orgId: string) =>
  rowsOf(Cursor)(
    (
      await db.execute(
        sql`select seq::text as seq from ledger.ask_cursors where org_id = ${orgId}`
      )
    ).rows
  )[0]?.seq ?? 0;

export const saveCursor = (db: LedgerReader, orgId: string, seq: number) =>
  db.execute(sql`
    insert into ledger.ask_cursors (org_id, seq) values (${orgId}, ${seq})
    on conflict (org_id) do update set seq = greatest(ledger.ask_cursors.seq, excluded.seq)`);
