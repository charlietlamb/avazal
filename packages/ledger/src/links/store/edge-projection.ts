import { sql } from "drizzle-orm";
import { edges } from "../../db/tables/edges";
import type { LedgerTx } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { rowsOf } from "../../store/store-call";
import { currentView } from "../current-view";
import { LogRow } from "../log-row";
import {
  currentEdges,
  envelopeClaims,
  keysOf,
  sameEdge,
  winner,
} from "./edge-rows";
import { pairOf } from "./log-append";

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
  const keys = views.map(([key]) => key);
  const current = await currentEdges(tx, orgId, keys);
  const claims = await envelopeClaims(tx, orgId, keys);
  const changed = views
    .map(([key, view]) => ({ key, edge: winner(view, claims.get(key)) }))
    .filter(({ key, edge }) => !sameEdge(edge, current.get(key)));
  await tx.execute(sql`
    update ledger.edges set until_seq = ${seq}
    where org_id = ${orgId} and until_seq is null
      and key = any(${keysOf(changed.map(({ key }) => key))})`);
  const opened = changed.flatMap(({ edge }) => (edge ? [edge] : []));
  if (opened.length > 0) {
    await tx.insert(edges).values(
      opened.map(({ key, from, to, ...edge }) => ({
        ...edge,
        orgId,
        key: Buffer.from(key, "hex"),
        fromRef: from,
        toRef: to,
        seq,
      }))
    );
  }
};
