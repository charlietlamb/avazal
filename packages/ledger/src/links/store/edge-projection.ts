import { sql } from "drizzle-orm";
import { Schema } from "effect";
import { edges } from "../../db/tables/edges";
import { Nullable } from "../../store/event-columns";
import type { LedgerTx } from "../../store/ledger-db";
import { byteaArray, textArray } from "../../store/pg-array";
import { rowsOf } from "../../store/store-call";
import { currentView, type ViewEdge } from "../current-view";
import { LogRow } from "../log-row";
import { pairOf } from "./log-append";

const CurrentEdge = Schema.Struct({
  key: Schema.String,
  tier: Schema.String,
  confidence: Nullable(Schema.Number),
  basis: Schema.String,
});

export const LOG_COLUMNS = sql`l.seq, encode(l.key, 'hex') as key, l.from_ref as "from", l.to_ref as "to",
  l.rel, l.op, l.tier, l.confidence, l.method, l.linker_version as "linkerVersion",
  encode(l.evidence_hash, 'hex') as "evidenceHash", l.decided_by as "decidedBy"`;

const pairRows = async (
  tx: LedgerTx,
  orgId: string,
  pairs: readonly (readonly [string, string])[]
) => {
  const { rows } = await tx.execute(sql`
    select ${LOG_COLUMNS}
    from unnest(${textArray(pairs.map(([a]) => a))}, ${textArray(pairs.map(([, b]) => b))}) as p(a, b)
    join ledger.link_log l on l.org_id = ${orgId}
      and ((l.from_ref = p.a and l.to_ref = p.b) or (l.from_ref = p.b and l.to_ref = p.a))`);
  return rowsOf(LogRow)(rows);
};

const unchanged = (
  view: ViewEdge | undefined,
  current: typeof CurrentEdge.Type | undefined
) =>
  view !== undefined &&
  current !== undefined &&
  view.tier === current.tier &&
  view.confidence === current.confidence &&
  view.basis === current.basis;

export const projectPairs = async (
  tx: LedgerTx,
  orgId: string,
  pairs: readonly (readonly [string, string])[],
  seq: number
) => {
  const logRows = await pairRows(tx, orgId, pairs);
  const views = [
    ...Map.groupBy(logRows, (row) => pairOf(row.from, row.to)).values(),
  ].flatMap((rows) => [...currentView(rows)]);
  const keys = byteaArray(views.map(([key]) => Buffer.from(key, "hex")));
  const { rows } = await tx.execute(sql`
    select encode(key, 'hex') as key, tier, confidence, basis from ledger.edges
    where org_id = ${orgId} and origin = 'log' and until_seq is null
      and key = any(${keys})`);
  const current = new Map(
    rowsOf(CurrentEdge)(rows).map((row) => [row.key, row])
  );
  const changed = views.filter(
    ([key, view]) => !unchanged(view, current.get(key))
  );
  await tx.execute(sql`
    update ledger.edges set until_seq = ${seq}
    where org_id = ${orgId} and origin = 'log' and until_seq is null
      and key = any(${byteaArray(changed.map(([key]) => Buffer.from(key, "hex")))})`);
  const opened = changed.flatMap(([, view]) => (view ? [view] : []));
  if (opened.length > 0) {
    await tx
      .insert(edges)
      .values(
        opened.map((view) => ({
          orgId,
          key: Buffer.from(view.key, "hex"),
          fromRef: view.from,
          toRef: view.to,
          rel: view.rel,
          relClass: view.relClass,
          tier: view.tier,
          confidence: view.confidence,
          origin: "log",
          basis: view.basis,
          seq,
        }))
      )
      .onConflictDoNothing({
        target: [edges.orgId, edges.key],
        where: sql`until_seq is null`,
      });
  }
};
