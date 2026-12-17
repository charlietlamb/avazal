import { sql } from "drizzle-orm";
import { Array as Arr, Schema } from "effect";
import { edges } from "../db/tables/edges";
import { isHumanTier, LinkTier } from "../schema/tier";
import { Nullable } from "./event-columns";
import type { LedgerTx } from "./ledger-db";
import { byteaArray, int8Array } from "./pg-array";
import { rowsOf } from "./store-call";
import { WRITE_BATCH_ROWS } from "./write-batch-rows";

export const EdgeRow = Schema.Struct({
  key: Schema.String,
  from: Schema.String,
  to: Schema.String,
  rel: Schema.String,
  relClass: Schema.String,
  tier: LinkTier,
  confidence: Nullable(Schema.Number),
  origin: Schema.Literal("envelope", "log"),
  basis: Schema.String,
  eventId: Nullable(Schema.String),
});
export type EdgeRow = typeof EdgeRow.Type;

export interface EdgeRange {
  readonly edge: EdgeRow;
  readonly seq: number;
  readonly untilSeq?: number;
}

export interface EdgeClose {
  readonly at: number;
  readonly key: string;
}

const EDGE_COLUMNS = sql`encode(g.key, 'hex') as key, g.from_ref as "from", g.to_ref as "to",
  g.rel, g.rel_class as "relClass", g.tier, g.confidence, g.origin, g.basis, g.event_id as "eventId"`;

const hexBytes = (key: string) => Buffer.from(key, "hex");

const keysOf = (keys: readonly string[]) => byteaArray(keys.map(hexBytes));

const byKey = (rows: readonly EdgeRow[]) =>
  new Map(rows.map((row) => [row.key, row]));

export const currentEdges = async (
  tx: LedgerTx,
  orgId: string,
  keys: readonly string[]
) => {
  const { rows } = await tx.execute(sql`
    select ${EDGE_COLUMNS} from ledger.edges g
    where g.org_id = ${orgId} and g.until_seq is null and g.key = any(${keysOf(keys)})`);
  return byKey(rowsOf(EdgeRow)(rows));
};

export const envelopeClaims = async (
  tx: LedgerTx,
  orgId: string,
  keys: readonly string[]
) => {
  const { rows } = await tx.execute(sql`
    select distinct on (g.key) ${EDGE_COLUMNS} from ledger.edges g
    join ledger.current_versions v on v.org_id = g.org_id and v.event_id = g.event_id and v.until_seq is null
    where g.org_id = ${orgId} and g.origin = 'envelope' and g.key = any(${keysOf(keys)})
    order by g.key, g.seq desc`);
  return byKey(rowsOf(EdgeRow)(rows));
};

const rank = (edge: EdgeRow) => {
  if (isHumanTier(edge.tier)) {
    return 2;
  }
  return edge.origin === "envelope" ? 1 : 0;
};

export const winner = (...candidates: readonly (EdgeRow | undefined)[]) =>
  candidates.reduce<EdgeRow | undefined>(
    (best, edge) =>
      edge && (best === undefined || rank(edge) > rank(best)) ? edge : best,
    undefined
  );

export const sameEdge = (left?: EdgeRow, right?: EdgeRow) =>
  left?.origin === right?.origin &&
  left?.tier === right?.tier &&
  left?.confidence === right?.confidence &&
  left?.basis === right?.basis &&
  left?.eventId === right?.eventId;

export const writeRanges = async (
  tx: LedgerTx,
  orgId: string,
  closes: readonly EdgeClose[],
  opens: readonly EdgeRange[]
) => {
  if (closes.length > 0) {
    await tx.execute(sql`
      update ledger.edges g set until_seq = c.at
      from unnest(${keysOf(closes.map(({ key }) => key))}, ${int8Array(closes.map(({ at }) => at))}) as c(key, at)
      where g.org_id = ${orgId} and g.key = c.key and g.until_seq is null`);
  }
  for (const batch of Arr.chunksOf(opens, WRITE_BATCH_ROWS)) {
    await tx.insert(edges).values(
      batch.map(({ edge: { key, from, to, ...edge }, seq, untilSeq }) => ({
        ...edge,
        orgId,
        key: hexBytes(key),
        fromRef: from,
        toRef: to,
        seq,
        untilSeq,
      }))
    );
  }
};
