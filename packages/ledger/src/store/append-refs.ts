import { sql } from "drizzle-orm";
import { Schema } from "effect";
import { EventId } from "../schema/ids";
import type { LedgerTx } from "./ledger-db";
import { textArray } from "./pg-array";
import type { PreparedEvent } from "./prepare-event";
import { rowsOf } from "./store-call";

export interface UnresolvedRefs {
  readonly foreign: ReadonlySet<string>;
  readonly unseen: ReadonlySet<string>;
}

const isEventId = Schema.is(EventId);

const StoredRef = Schema.Struct({ id: Schema.String, own: Schema.Boolean });

export const unresolvedRefs = async (
  tx: LedgerTx,
  orgId: string,
  items: readonly PreparedEvent[]
): Promise<UnresolvedRefs> => {
  const targets = [
    ...new Set(items.flatMap((item) => item.refs.map((ref) => ref.to))),
  ].filter(isEventId);
  if (targets.length === 0) {
    return { foreign: new Set(), unseen: new Set() };
  }
  const { rows } = await tx.execute(
    sql`select id, bool_or(org_id = ${orgId}) as own from ledger.events where id = any(${textArray(targets)}) group by id`
  );
  const stored = rowsOf(StoredRef)(rows);
  const own = new Set(stored.filter((row) => row.own).map((row) => row.id));
  return {
    foreign: new Set(stored.filter((row) => !row.own).map((row) => row.id)),
    unseen: new Set(targets.filter((to) => !own.has(to))),
  };
};
