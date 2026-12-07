import { sql } from "drizzle-orm";
import { Schema } from "effect";
import { EventId } from "../schema/ids";
import type { LedgerTx } from "./ledger-db";
import { textArray } from "./pg-array";
import type { PreparedEvent } from "./prepare-event";
import { rowsOf } from "./store-call";
import { visibleRef, wholeOrg } from "./visible";

export interface UnresolvedRefs {
  readonly foreign: ReadonlySet<string>;
  readonly unseen: ReadonlySet<string>;
}

const isEventId = Schema.is(EventId);

const TargetRef = Schema.Struct({
  id: Schema.String,
  foreign: Schema.Boolean,
  readable: Schema.Boolean,
});

export const unresolvedRefs = async (
  tx: LedgerTx,
  orgId: string,
  asOfSeq: number,
  items: readonly PreparedEvent[]
): Promise<UnresolvedRefs> => {
  const targets = [
    ...new Set(items.flatMap((item) => item.refs.map((ref) => ref.to))),
  ].filter(isEventId);
  if (targets.length === 0) {
    return { foreign: new Set(), unseen: new Set() };
  }
  const { rows } = await tx.execute(sql`
    select t.id, coalesce(bool_and(f.org_id <> ${orgId}), false) as foreign,
      ${visibleRef(wholeOrg(orgId), asOfSeq, sql`t.id`)} as readable
    from unnest(${textArray(targets)}) as t(id)
    left join ledger.events f on f.id = t.id
    group by t.id`);
  const refs = rowsOf(TargetRef)(rows);
  return {
    foreign: new Set(refs.filter((ref) => ref.foreign).map((ref) => ref.id)),
    unseen: new Set(refs.filter((ref) => !ref.readable).map((ref) => ref.id)),
  };
};
