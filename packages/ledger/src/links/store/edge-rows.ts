import { sql } from "drizzle-orm";
import { Schema } from "effect";
import { Nullable } from "../../store/event-columns";
import type { LedgerTx } from "../../store/ledger-db";
import { byteaArray } from "../../store/pg-array";
import { rowsOf } from "../../store/store-call";
import type { ViewEdge } from "../current-view";

export const EdgeRow = Schema.Struct({
  key: Schema.String,
  from: Schema.String,
  to: Schema.String,
  rel: Schema.String,
  relClass: Schema.String,
  tier: Schema.String,
  confidence: Nullable(Schema.Number),
  origin: Schema.Literal("envelope", "log"),
  basis: Schema.String,
  eventId: Nullable(Schema.String),
});
export type EdgeRow = typeof EdgeRow.Type;

const EDGE_COLUMNS = sql`encode(g.key, 'hex') as key, g.from_ref as "from", g.to_ref as "to",
  g.rel, g.rel_class as "relClass", g.tier, g.confidence, g.origin, g.basis, g.event_id as "eventId"`;

const byKey = (rows: readonly EdgeRow[]) =>
  new Map(rows.map((row) => [row.key, row]));

export const keysOf = (keys: readonly string[]) =>
  byteaArray(keys.map((key) => Buffer.from(key, "hex")));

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

const logEdge = (view: ViewEdge): EdgeRow => ({
  key: view.key,
  from: view.from,
  to: view.to,
  rel: view.rel,
  relClass: view.relClass,
  tier: view.tier,
  confidence: view.confidence,
  origin: "log",
  basis: view.basis,
  eventId: undefined,
});

export const winner = (
  view: ViewEdge | undefined,
  claim: EdgeRow | undefined
): EdgeRow | undefined =>
  view?.decided ? logEdge(view) : (claim ?? (view && logEdge(view)));

export const sameEdge = (left?: EdgeRow, right?: EdgeRow) =>
  left?.origin === right?.origin &&
  left?.tier === right?.tier &&
  left?.confidence === right?.confidence &&
  left?.basis === right?.basis &&
  left?.eventId === right?.eventId;
