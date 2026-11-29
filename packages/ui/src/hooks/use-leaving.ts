import { useCallback, useState } from "react";

const keysOf = <T>(items: readonly T[], keyOf: (item: T) => string) =>
  items.map(keyOf).join("\n");

export const withLeft = <T>(
  previous: readonly T[],
  items: readonly T[],
  keyOf: (item: T) => string
) => {
  const shown = [...items];
  let at = 0;
  for (const item of previous) {
    const index = shown.findIndex((entry) => keyOf(entry) === keyOf(item));
    if (index === -1) {
      shown.splice(at, 0, item);
      at += 1;
    } else {
      at = index + 1;
    }
  }
  return shown;
};

export function useLeaving<T>(
  items: readonly T[],
  keyOf: (item: T) => string
) {
  const [previous, setPrevious] = useState(items);
  const shown = withLeft(previous, items, keyOf);
  if (keysOf(shown, keyOf) !== keysOf(previous, keyOf)) {
    setPrevious(shown);
  }
  const present = new Set(items.map(keyOf));
  const left = useCallback(
    (key: string) =>
      setPrevious((kept) => kept.filter((item) => keyOf(item) !== key)),
    [keyOf]
  );
  return {
    items: shown,
    leaving: (key: string) => !present.has(key),
    left,
  };
}
