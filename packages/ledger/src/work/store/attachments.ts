import type { LedgerTx } from "../../store/ledger-db";
import type { MemberRow } from "../types";
import { AUTO_CLUSTER, edgesAround, type LinkEdge, SHARED } from "./bridges";
import { partOfOf } from "./members-read";
import { reconcileMembers } from "./members-write";
import type { NextSeq } from "./tx-rows";

const MEMBER_KINDS = ["touches", "auto"] as const;

const rowOf = (
  kind: MemberRow["kind"],
  subject: string,
  workId: string | undefined,
  edge: LinkEdge
): MemberRow[] =>
  workId === undefined
    ? []
    : [{ kind, subject, workId, via: edge.key, confidence: edge.confidence }];

const strongest = (rows: readonly MemberRow[]) => {
  const best = new Map<string, MemberRow>();
  for (const row of rows) {
    const id = `${row.subject}\u0000${row.workId}`;
    const held = best.get(id);
    if (
      held === undefined ||
      (held.kind === "auto" && row.kind === "touches")
    ) {
      best.set(id, row);
    }
  }
  return [...best.values()];
};

export const attachMembers = async (
  tx: LedgerTx,
  orgId: string,
  asOfSeq: number,
  nextSeq: NextSeq,
  affected: readonly string[]
) => {
  const near = [
    ...(await edgesAround(tx, orgId, asOfSeq, SHARED, affected)),
    ...(await edgesAround(tx, orgId, asOfSeq, AUTO_CLUSTER, affected)),
  ];
  const holders = [
    ...new Set([...affected, ...near.flatMap((edge) => [edge.from, edge.to])]),
  ];
  const shared = await edgesAround(tx, orgId, asOfSeq, SHARED, holders);
  const auto = await edgesAround(tx, orgId, asOfSeq, AUTO_CLUSTER, holders);
  const works = await partOfOf(tx, orgId, [
    ...new Set([...shared, ...auto].flatMap((edge) => [edge.from, edge.to])),
  ]);
  const rows = [
    ...shared.flatMap((edge) =>
      rowOf("touches", edge.from, works.get(edge.to), edge)
    ),
    ...auto.flatMap((edge) => [
      ...rowOf("auto", edge.from, works.get(edge.to), edge),
      ...rowOf("auto", edge.to, works.get(edge.from), edge),
    ]),
  ].filter((row) => works.get(row.subject) !== row.workId);
  await reconcileMembers(
    tx,
    orgId,
    nextSeq,
    holders,
    MEMBER_KINDS,
    strongest(rows)
  );
};
