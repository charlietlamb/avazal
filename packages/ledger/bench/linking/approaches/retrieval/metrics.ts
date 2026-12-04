import { type DevCase, workTargets } from "./cases";

const depths = [1, 3, 5, 10, 20, 30] as const;

export interface Observation {
  readonly ms: number;
  readonly query: DevCase;
  readonly targets: readonly string[];
}

const measures = (
  rows: readonly Observation[],
  level: "exact" | "work",
  depth: number
) => {
  let hit = 0;
  let gold = 0;
  let visible = 0;
  for (const { query, targets } of rows) {
    const top = targets.slice(0, depth);
    const eligible = query.snapshot.anchors.map(({ subject }) => subject);
    const found = level === "exact" ? new Set(top) : workTargets(query, top);
    const possible =
      level === "exact" ? new Set(eligible) : workTargets(query, eligible);
    const truth = level === "exact" ? query.targets : query.work;
    hit += truth.intersection(found).size;
    visible += truth.intersection(possible).size;
    gold += truth.size;
  }
  return { hit, gold, visible, recall: gold ? hit / gold : null };
};

export const summarize = (observations: readonly Observation[]) => {
  const slices = new Map<string, Observation[]>();
  for (const row of observations) {
    const { tier, ids, source } = row.query;
    for (const key of ["all", tier, ids, source, `${tier}/${ids}`]) {
      const slice = slices.get(key) ?? [];
      slice.push(row);
      slices.set(key, slice);
    }
  }
  const times = observations.map(({ ms }) => ms).sort((a, b) => a - b);
  return {
    ms: {
      p50: times[Math.ceil(0.5 * times.length) - 1],
      p95: times[Math.ceil(0.95 * times.length) - 1],
    },
    slices: Object.fromEntries(
      [...slices].map(([key, rows]) => [
        key,
        {
          focals: rows.length,
          exact: Object.fromEntries(
            depths.map((depth) => [depth, measures(rows, "exact", depth)])
          ),
          work: Object.fromEntries(
            depths.map((depth) => [depth, measures(rows, "work", depth)])
          ),
        },
      ])
    ),
  };
};
