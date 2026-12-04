import type { LogWritten } from "../../schema/link";

export const signature = (...parts: readonly unknown[]) =>
  JSON.stringify(parts);

export const freshness = <A>(
  items: readonly A[],
  keyOf: (item: A) => string,
  signatureOf: (item: A) => string,
  latest: ReadonlyMap<string, string>
) => {
  const seen = new Map(latest);
  return items.map((item) => {
    const key = keyOf(item);
    const next = signatureOf(item);
    if (seen.get(key) === next) {
      return false;
    }
    seen.set(key, next);
    return true;
  });
};

export const writtenOf = (
  fresh: readonly boolean[],
  seqs: readonly number[]
): LogWritten[] => {
  const pending = [...seqs];
  return fresh.map((isFresh) => {
    const seq = isFresh ? pending.shift() : undefined;
    return seq === undefined ? { _tag: "skipped" } : { _tag: "logged", seq };
  });
};

export const pairOf = (from: string, to: string) =>
  [from, to].toSorted().join("\u0000");
