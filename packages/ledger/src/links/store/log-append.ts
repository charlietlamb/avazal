import type { LogWritten } from "../../schema/link";

export const signature = (...parts: readonly unknown[]) =>
  JSON.stringify(parts);

export const unrepeated = <A>(
  items: readonly A[],
  keyOf: (item: A) => string,
  signatureOf: (item: A) => string,
  latest: ReadonlyMap<string, string>
) => {
  const seen = new Map(latest);
  return items.filter((item) => {
    const key = keyOf(item);
    const next = signatureOf(item);
    if (seen.get(key) === next) {
      return false;
    }
    seen.set(key, next);
    return true;
  });
};

export const writtenOf = <A>(
  items: readonly A[],
  logged: ReadonlyMap<A, number>
): LogWritten[] =>
  items.map((item) => {
    const seq = logged.get(item);
    return seq === undefined ? { _tag: "skipped" } : { _tag: "logged", seq };
  });

export const pairOf = (from: string, to: string) =>
  [from, to].toSorted().join("\u0000");
