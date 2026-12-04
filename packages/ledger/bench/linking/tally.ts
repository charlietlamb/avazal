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

export const summarize = (map: ReadonlyMap<string, Count>) =>
  Object.fromEntries(
    [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, { n, correct }]) => [
        key,
        { n, correct, precision: ratio(correct, n) },
      ])
  );
