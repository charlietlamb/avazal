import { type Bar, quantile } from "./suite";

const P95_BUDGET_MS = 2000;

export interface Timed {
  readonly costUsd: number;
  readonly latencyMs: number;
}

export interface PerfBudget {
  readonly costPerThousandUsd: number;
  readonly title: string;
  readonly unit: string;
}

export const perfBars = (
  budget: PerfBudget,
  results: readonly Timed[]
): readonly Bar[] => {
  const latencies = results
    .filter((r) => r.costUsd > 0)
    .map((r) => r.latencyMs);
  const p95 = quantile(latencies, 0.95);
  const perThousand =
    (results.reduce((sum, r) => sum + r.costUsd, 0) /
      Math.max(results.length, 1)) *
    1000;
  return [
    {
      name: `${budget.title}: Jev latency p95 (cases that called Jev)`,
      target: `< ${P95_BUDGET_MS} ms`,
      value: `${p95} ms over ${latencies.length} calls (p50 ${quantile(latencies, 0.5)} ms)`,
      pass: p95 < P95_BUDGET_MS,
    },
    {
      name: `${budget.title}: cost per 1,000 ${budget.unit}`,
      target: `< $${budget.costPerThousandUsd.toFixed(2)}`,
      value: `$${perThousand.toFixed(4)}`,
      pass: perThousand < budget.costPerThousandUsd,
    },
  ];
};
