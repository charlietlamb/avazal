import { sql } from "drizzle-orm";
import { Schema } from "effect";
import { Meter } from "../../schema/usage";
import type { LedgerDb } from "../ledger-db";
import { select } from "../store-call";

const TotalRow = Schema.Struct({
  meter: Meter,
  quantity: Schema.Number,
  spentUsd: Schema.Number,
});

export const meterTotals = (db: LedgerDb, orgId: string, since: string) =>
  select(
    db,
    TotalRow,
    sql`select meter, sum(quantity)::float8 as quantity, sum(spent_usd)::float8 as "spentUsd"
      from ledger.usage where org_id = ${orgId} and day >= ${since}::date group by meter`
  );
