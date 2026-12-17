import { sql } from "drizzle-orm";
import { Array as Arr } from "effect";
import { currentVersions } from "../../db/tables/current-versions";
import { versionLog } from "../../db/tables/version-log";
import type { LedgerTx } from "../../store/ledger-db";
import { int8Array, textArray } from "../../store/pg-array";
import { WRITE_BATCH_ROWS } from "../../store/write-batch-rows";

export interface Swap {
  readonly change: "append" | "replay" | "quarantine" | "reactivate";
  readonly eventId: string | null;
  readonly logicalId: string;
}

const closeCurrent = (
  tx: LedgerTx,
  orgId: string,
  logged: readonly { logicalId: string; seq: number }[]
) =>
  tx.execute(sql`
    with closed as (
      update ledger.current_versions c set until_seq = n.seq
      from unnest(${textArray(logged.map((row) => row.logicalId))}, ${int8Array(logged.map((row) => row.seq))}) as n(logical_id, seq)
      where c.org_id = ${orgId} and c.logical_id = n.logical_id and c.until_seq is null
      returning c.event_id, n.seq
    )
    update ledger.edges g set until_seq = closed.seq
    from closed
    where g.org_id = ${orgId} and g.event_id = closed.event_id and g.origin = 'envelope' and g.until_seq is null`);

const reopenEdges = (
  tx: LedgerTx,
  orgId: string,
  opened: readonly { eventId: string | null; seq: number }[]
) =>
  tx.execute(sql`
    insert into ledger.edges (org_id, key, from_ref, to_ref, rel, rel_class, tier, confidence, origin, basis, event_id, seq)
    select distinct on (g.key) g.org_id, g.key, g.from_ref, g.to_ref, g.rel, g.rel_class, g.tier, g.confidence, g.origin, g.basis, g.event_id, n.seq
    from unnest(${textArray(opened.map((row) => row.eventId ?? ""))}, ${int8Array(opened.map((row) => row.seq))}) as n(event_id, seq)
    join ledger.edges g on g.event_id = n.event_id
    where g.org_id = ${orgId} and g.origin = 'envelope' and g.until_seq is not null
    order by g.key, g.seq desc`);

export const swapVersions = async (
  tx: LedgerTx,
  orgId: string,
  swaps: readonly Swap[]
) => {
  const logged: (typeof versionLog.$inferSelect)[] = [];
  for (const batch of Arr.chunksOf(swaps, WRITE_BATCH_ROWS)) {
    logged.push(
      ...(await tx
        .insert(versionLog)
        .values(batch.map((swap) => ({ orgId, ...swap })))
        .returning())
    );
  }
  await closeCurrent(tx, orgId, logged);
  const opened = logged.flatMap(({ logicalId, seq, eventId }) =>
    eventId === null ? [] : [{ orgId, logicalId, seq, eventId }]
  );
  for (const batch of Arr.chunksOf(opened, WRITE_BATCH_ROWS)) {
    await tx.insert(currentVersions).values(batch);
  }
  const reactivated = logged.filter(({ change }) => change === "reactivate");
  if (reactivated.length > 0) {
    await reopenEdges(tx, orgId, reactivated);
  }
  return logged.reduce((highest, { seq }) => Math.max(highest, seq), 0);
};
