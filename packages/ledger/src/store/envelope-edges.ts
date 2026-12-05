import { currentEdges, type EdgeRange, winner, writeRanges } from "./edge-rows";
import type { LedgerTx } from "./ledger-db";
import type { PreparedEvent } from "./prepare-event";

export const insertEdges = async (
  tx: LedgerTx,
  orgId: string,
  fresh: readonly PreparedEvent[],
  seqs: ReadonlyMap<string, number>,
  foreign: ReadonlySet<string>
) => {
  const refs = fresh.flatMap((event) =>
    event.refs
      .filter((ref) => !foreign.has(ref.target))
      .map(
        (ref): EdgeRange => ({
          seq: seqs.get(event.id) ?? 0,
          edge: {
            key: Buffer.from(ref.key).toString("hex"),
            from: ref.from,
            to: ref.to,
            rel: ref.rel,
            relClass: ref.relClass,
            tier: event.refTier,
            confidence: undefined,
            origin: "envelope",
            basis: event.basis,
            eventId: event.id,
          },
        })
      )
  );
  const ranges = [...new Map(refs.map((ref) => [ref.edge.key, ref])).values()];
  const current = await currentEdges(
    tx,
    orgId,
    ranges.map(({ edge }) => edge.key)
  );
  const outranked = (range: EdgeRange) => {
    const held = current.get(range.edge.key);
    return held !== undefined && winner(held, range.edge) === held;
  };
  await writeRanges(
    tx,
    orgId,
    ranges
      .filter((range) => current.has(range.edge.key) && !outranked(range))
      .map(({ edge, seq }) => ({ key: edge.key, at: seq })),
    ranges.map((range) =>
      outranked(range) ? { ...range, untilSeq: range.seq } : range
    )
  );
};
