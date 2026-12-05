import { sql } from "drizzle-orm";
import { Schema } from "effect";
import type { LedgerTx } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import type { PreparedEvent } from "../../store/prepare-event";
import { rowsOf } from "../../store/store-call";

const Current = Schema.Struct({
  logicalId: Schema.String,
  eventId: Schema.String,
  sameOrigin: Schema.Boolean,
});

export const authorizeReplay = async (
  tx: LedgerTx,
  orgId: string,
  original: string,
  items: readonly PreparedEvent[]
) => {
  const { rows } = await tx.execute(sql`
    select c.logical_id as "logicalId", c.event_id as "eventId",
      exists (
        select 1 from ledger.version_backing v
        join ledger.deliveries d on d.org_id = v.org_id and d.id = v.delivery_id
        where v.org_id = c.org_id and v.event_id = c.event_id
          and coalesce(d.replay_of, d.id) = ${original}
      ) as "sameOrigin"
    from ledger.current_versions c
    where c.org_id = ${orgId} and c.until_seq is null
      and c.logical_id = any(${textArray(items.map(({ logicalId }) => logicalId))})`);
  const current = new Map(
    rowsOf(Current)(rows).map((row) => [row.logicalId, row])
  );
  return items.map((item) => {
    const existing = current.get(item.logicalId);
    return {
      ...item,
      expects: existing?.eventId ?? null,
      replayBlocked: existing !== undefined && !existing.sameOrigin,
    };
  });
};
