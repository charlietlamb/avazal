import { sql } from "drizzle-orm";
import { Schema } from "effect";
import type { LedgerDb, LedgerTx } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { rowsOf } from "../../store/store-call";

const Current = Schema.Struct({
  logicalId: Schema.String,
  eventId: Schema.String,
});

export const currentEventIds = async (
  tx: LedgerDb | LedgerTx,
  orgId: string,
  logicalIds: readonly string[]
) => {
  const { rows } = await tx.execute(sql`
    select logical_id as "logicalId", event_id as "eventId" from ledger.current_versions
    where org_id = ${orgId} and until_seq is null and logical_id = any(${textArray(logicalIds)})`);
  return new Map(
    rowsOf(Current)(rows).map(({ logicalId, eventId }) => [logicalId, eventId])
  );
};
