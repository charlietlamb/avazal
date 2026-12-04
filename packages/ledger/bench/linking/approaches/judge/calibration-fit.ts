import { fitStacker, stackOf } from "../../../../src/links/scorer";
import type { Scored } from "../../calibration";

type Calibrator = (p: number) => number;

export const platt = (rows: readonly Scored[]): Calibrator => {
  const weights = fitStacker(
    rows.map(({ p, label }) => ({ feature: p, judge: 0.5, label }))
  );
  if (weights[0] < 0) {
    const prior = rows.filter(({ label }) => label).length / rows.length;
    return () => prior;
  }
  return (p) => stackOf(weights, p, 0.5);
};

interface Block {
  hi: number;
  n: number;
  positives: number;
}
const average = ({ positives, n }: Block) => positives / n;

export const isotonic = (rows: readonly Scored[]): Calibrator => {
  const blocks: Block[] = [];
  for (const [hi, ties] of Map.groupBy(
    [...rows].sort((a, b) => a.p - b.p),
    ({ p }) => p
  )) {
    const block = {
      hi,
      n: ties.length,
      positives: ties.filter(({ label }) => label).length,
    };
    let left = blocks.at(-1);
    while (left && average(left) > average(block)) {
      block.n += left.n;
      block.positives += left.positives;
      blocks.pop();
      left = blocks.at(-1);
    }
    blocks.push(block);
  }
  return (p) => {
    const block = blocks.find(({ hi }) => p <= hi) ?? blocks.at(-1);
    return block ? average(block) : p;
  };
};

export const conformalThreshold = (
  byOrg: ReadonlyMap<string, readonly Scored[]>,
  alpha = 0.05
) => {
  const scores = Array.from(byOrg.values(), (rows) =>
    Math.max(...rows.map(({ p, label }) => (label ? 1 - p : p)))
  ).sort((a, b) => a - b);
  return scores[Math.ceil((scores.length + 1) * (1 - alpha)) - 1] ?? 1;
};

export const predictionSet = (p: number, q: number) =>
  [false, true].filter((label) => (label ? 1 - p : p) <= q);
