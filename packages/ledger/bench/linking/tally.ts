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

const logFactorials = (n: number) => {
  const table = [0];
  for (let i = 1; i <= n; i += 1) {
    table.push((table[i - 1] ?? 0) + Math.log(i));
  }
  return table;
};

const atLeast = (k: number, n: number, p: number, logFact: number[]) => {
  let sum = 0;
  for (let i = k; i <= n; i += 1) {
    sum += Math.exp(
      (logFact[n] ?? 0) -
        (logFact[i] ?? 0) -
        (logFact[n - i] ?? 0) +
        i * Math.log(p) +
        (n - i) * Math.log1p(-p)
    );
  }
  return sum;
};

export const clopperLower = (correct: number, n: number, alpha = 0.05) => {
  if (n === 0 || correct === 0) {
    return 0;
  }
  if (correct === n) {
    return rounded(alpha ** (1 / n));
  }
  const logFact = logFactorials(n);
  let low = 0;
  let high = correct / n;
  for (let step = 0; step < 50; step += 1) {
    const mid = (low + high) / 2;
    if (atLeast(correct, n, mid, logFact) < alpha) {
      low = mid;
    } else {
      high = mid;
    }
  }
  return Math.floor(low * 10_000) / 10_000;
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
