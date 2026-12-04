import type { Scored } from "../../calibration";

export interface FeatureRow extends Scored {
  readonly features: readonly number[];
}

const logistic = (z: number) => 1 / (1 + Math.exp(-z));
const dot = (a: readonly number[], b: readonly number[]) =>
  a.reduce((sum, x, i) => sum + x * (b[i] ?? 0), 0);
const design = (xs: readonly number[]) => [1, ...xs.map((p) => 2 * p - 1)];

export const fitCombiner = (rows: readonly FeatureRow[]) => {
  const data = rows.map(({ features, label }) => ({
    x: design(features),
    y: Number(label),
  }));
  const w = Array.from(data[0]?.x ?? [], () => 0);
  for (let i = 0; i < 400 && data.length; i++) {
    const gradient = w.map(() => 0);
    for (const { x, y } of data) {
      const error = logistic(dot(x, w)) - y;
      for (const [j, value] of x.entries()) {
        gradient[j] = (gradient[j] ?? 0) + value * error;
      }
    }
    for (const [j, value] of w.entries()) {
      const penalty = j === 0 ? 0 : 0.03 * value;
      w[j] = value - 0.4 * ((gradient[j] ?? 0) / data.length + penalty);
    }
  }
  return (features: readonly number[]) => logistic(dot(design(features), w));
};
