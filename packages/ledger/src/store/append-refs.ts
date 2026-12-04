import { sql } from "drizzle-orm";
import { Schema } from "effect";
import { EventId } from "../schema/ids";
import type { LedgerTx } from "./ledger-db";
import { textArray } from "./pg-array";
import type { PreparedEvent } from "./prepare-event";
import { rowsOf } from "./store-call";

const isEventId = Schema.is(EventId);

export const foreignRefs = async (
  tx: LedgerTx,
  orgId: string,
  items: readonly PreparedEvent[]
): Promise<ReadonlySet<string>> => {
  const targets = [
    ...new Set(items.flatMap((item) => item.refs.map((ref) => ref.to))),
  ].filter(isEventId);
  if (targets.length === 0) {
    return new Set();
  }
  const { rows } = await tx.execute(
    sql`select id from ledger.events where org_id = ${orgId} and id = any(${textArray(targets)})`
  );
  const known = new Set(
    rowsOf(Schema.Struct({ id: Schema.String }))(rows).map((row) => row.id)
  );
  return new Set(targets.filter((to) => !known.has(to)));
};
