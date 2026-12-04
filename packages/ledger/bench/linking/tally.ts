export interface Count {
  correct: number;
  n: number;
}

export const ratio = (correct: number, n: number) =>
  n === 0 ? null : Math.round((correct / n) * 10_000) / 10_000;

export const bump = (map: Map<string, Count>, key: string, ok: boolean) => {
  const count = map.get(key) ?? { n: 0, correct: 0 };
  count.n += 1;
  count.correct += Number(ok);
  map.set(key, count);
};

const Z = 1.96;

const rounded = (value: number) => Math.round(value * 10_000) / 10_000;

export const wilson = (correct: number, n: number) => {
  if (n === 0) {
    return null;
  }
  const p = correct / n;
  const denominator = 1 + (Z * Z) / n;
  const centre = (p + (Z * Z) / (2 * n)) / denominator;
  const spread =
    (Z * Math.sqrt((p * (1 - p)) / n + (Z * Z) / (4 * n * n))) / denominator;
  return [rounded(centre - spread), rounded(centre + spread)] as const;
};

export const summarize = (map: ReadonlyMap<string, Count>) =>
  Object.fromEntries(
    [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, { n, correct }]) => [
        key,
        { n, correct, precision: ratio(correct, n), ci95: wilson(correct, n) },
      ])
  );
