import type { Decision } from "../../src/links/cascade";
import { ratio } from "./tally";

export interface Scored {
  readonly label: boolean;
  readonly p: number;
}

const BINS = 10;

export const calibration = (scored: readonly Scored[]) => {
  const bins = Array.from({ length: BINS }, () => ({ n: 0, p: 0, y: 0 }));
  let brier = 0;
  for (const { p, label } of scored) {
    const bin = bins[Math.min(BINS - 1, Math.floor(p * BINS))];
    if (bin) {
      bin.n += 1;
      bin.p += p;
      bin.y += Number(label);
    }
    brier += (p - Number(label)) ** 2;
  }
  const total = scored.length;
  const ece = bins.reduce(
    (sum, bin) =>
      bin.n === 0
        ? sum
        : sum + (bin.n / total) * Math.abs(bin.p / bin.n - bin.y / bin.n),
    0
  );
  return {
    n: total,
    positives: scored.filter((row) => row.label).length,
    brier: ratio(brier, total),
    ece: Math.round(ece * 10_000) / 10_000,
    bins: bins.map((bin, i) => ({
      range: `${i / BINS}-${(i + 1) / BINS}`,
      n: bin.n,
      meanP: ratio(bin.p, bin.n),
      observed: ratio(bin.y, bin.n),
    })),
  };
};

export const groupBest = <
  D extends Pick<Decision, "final" | "kind" | "source">,
>(
  decisions: readonly D[]
) => {
  const best = new Map<string, D>();
  for (const decision of decisions) {
    const key = `${decision.source}|${decision.kind}`;
    const current = best.get(key);
    if (!current || decision.final > current.final) {
      best.set(key, decision);
    }
  }
  return [...best.values()];
};
