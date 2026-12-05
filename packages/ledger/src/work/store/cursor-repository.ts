import { sql } from "drizzle-orm";
import { Effect, Option, Schema } from "effect";
import type { LedgerDb } from "../../store/ledger-db";
import { select, selectOne } from "../../store/store-call";

const Watermark = Schema.Struct({
  orgId: Schema.String,
  seq: Schema.NumberFromString,
});

const Last = Schema.Struct({ seq: Schema.NumberFromString });

export const watermarks = (db: LedgerDb) =>
  select(
    db,
    Watermark,
    sql`select org_id as "orgId", seq::text as seq from ledger.watermarks`
  );

export const lastDerived = (db: LedgerDb, orgId: string) =>
  selectOne(
    db,
    Last,
    sql`select greatest(
      (select coalesce(max(seq), 0) from ledger.work_items where org_id = ${orgId}),
      (select coalesce(max(greatest(seq, coalesce(until_seq, 0))), 0) from ledger.work_members where org_id = ${orgId})
    )::text as seq`
  ).pipe(
    Effect.map(Option.match({ onNone: () => 0, onSome: ({ seq }) => seq }))
  );
