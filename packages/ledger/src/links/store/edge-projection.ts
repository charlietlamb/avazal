import { sql } from "drizzle-orm";
import {
  currentEdges,
  type EdgeClose,
  type EdgeRange,
  type EdgeRow,
  envelopeClaims,
  sameEdge,
  winner,
  writeRanges,
} from "../../store/edge-rows";
import type { LedgerTx } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { rowsOf } from "../../store/store-call";
import { currentView, type ViewEdge } from "../current-view";
import { LogRow } from "../log-row";
import { pairOf } from "./log-append";

export interface Logged {
  readonly from: string;
  readonly seq: number;
  readonly to: string;
}

interface Transition {
  readonly at: number;
  readonly edge: EdgeRow | undefined;
  readonly key: string;
}

export const LOG_COLUMNS = sql`l.seq, encode(l.key, 'hex') as key, l.from_ref as "from", l.to_ref as "to",
  l.rel, l.op, l.tier, l.confidence, l.method, l.linker_version as "linkerVersion",
  encode(l.evidence_hash, 'hex') as "evidenceHash", l.decided_by as "decidedBy"`;

const pairRows = async (
  tx: LedgerTx,
  orgId: string,
  logged: readonly Logged[]
) => {
  const pairs = [
    ...new Map(logged.map((row) => [pairOf(row.from, row.to), row])).values(),
  ];
  const { rows } = await tx.execute(sql`
    select ${LOG_COLUMNS}
    from unnest(${textArray(pairs.map(({ from }) => from))}, ${textArray(pairs.map(({ to }) => to))}) as p(a, b)
    join ledger.link_log l on l.org_id = ${orgId}
      and ((l.from_ref = p.a and l.to_ref = p.b) or (l.from_ref = p.b and l.to_ref = p.a))`);
  return rowsOf(LogRow)(rows);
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

const rangesOf = (
  transitions: readonly Transition[],
  current: ReadonlyMap<string, EdgeRow>
) => {
  const byKey = Map.groupBy(transitions, ({ key }) => key);
  const closes: EdgeClose[] = [...byKey]
    .filter(([key]) => current.has(key))
    .map(([key, steps]) => ({ key, at: steps[0]?.at ?? 0 }));
  const opens = [...byKey.values()].flatMap((steps) =>
    steps.flatMap(({ edge, at }, index): EdgeRange[] =>
      edge ? [{ edge, seq: at, untilSeq: steps[index + 1]?.at }] : []
    )
  );
  return { closes, opens };
};

export const projectPairs = async (
  tx: LedgerTx,
  orgId: string,
  logged: readonly Logged[]
) => {
  const logRows = await pairRows(tx, orgId, logged);
  const keys = [...new Set(logRows.map(({ key }) => key))];
  const current = await currentEdges(tx, orgId, keys);
  const claims = await envelopeClaims(tx, orgId, keys);
  const state = new Map<string, EdgeRow | undefined>(current);
  const seqsByPair = Map.groupBy(logged, ({ from, to }) => pairOf(from, to));
  const transitions = [
    ...Map.groupBy(logRows, ({ from, to }) => pairOf(from, to)),
  ].flatMap(([pair, rows]) =>
    (seqsByPair.get(pair) ?? [])
      .map(({ seq }) => seq)
      .toSorted((left, right) => left - right)
      .flatMap((at) =>
        [...currentView(rows.filter((row) => row.seq <= at))].flatMap(
          ([key, view]): Transition[] => {
            const edge = winner(view && logEdge(view), claims.get(key));
            if (sameEdge(edge, state.get(key))) {
              return [];
            }
            state.set(key, edge);
            return [{ key, at, edge }];
          }
        )
      )
  );
  const { closes, opens } = rangesOf(transitions, current);
  await writeRanges(tx, orgId, closes, opens);
};
