import type { LedgerTx } from "../../store/ledger-db";
import {
  CLUSTER,
  edgesAround,
  type LinkEdge,
  withoutSpreadAuto,
} from "./bridges";
import { membersOfWorks, partOfOf } from "./members-read";

export const closure = async (
  tx: LedgerTx,
  orgId: string,
  asOfSeq: number,
  seeds: readonly string[]
) => {
  const nodes = new Set(seeds);
  const edges = new Map<string, LinkEdge>();
  const oldWork = new Map<string, string>();
  let frontier = [...nodes];
  while (frontier.length > 0) {
    const found = await withoutSpreadAuto(
      tx,
      orgId,
      asOfSeq,
      await edgesAround(tx, orgId, asOfSeq, CLUSTER, frontier)
    );
    for (const edge of found) {
      edges.set(edge.key, edge);
    }
    const held = await partOfOf(tx, orgId, frontier);
    for (const [subject, workId] of held) {
      oldWork.set(subject, workId);
    }
    const siblings = await membersOfWorks(tx, orgId, [
      ...new Set(held.values()),
    ]);
    const reached = [
      ...found.flatMap((edge) => [edge.from, edge.to]),
      ...siblings,
    ].filter((subject) => !nodes.has(subject));
    frontier = [...new Set(reached)];
    for (const subject of frontier) {
      nodes.add(subject);
    }
  }
  return { nodes: [...nodes], edges: [...edges.values()], oldWork };
};
