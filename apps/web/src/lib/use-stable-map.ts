import { useState } from "react";
import { equalDeep } from "@/lib/equal-deep";

type Same<V> = (held: V, next: V) => boolean;

const covers = <K, V>(
  held: ReadonlyMap<K, V>,
  next: ReadonlyMap<K, V>,
  same: Same<V>
) =>
  [...next].every(([key, value]) => {
    const kept = held.get(key);
    return kept !== undefined && same(kept, value);
  });

export const useStableMap = <K, V>(
  next: ReadonlyMap<K, V>,
  same: Same<V> = equalDeep
) => {
  const [held, setHeld] = useState(next);
  if (held === next || (held.size === next.size && covers(held, next, same))) {
    return held;
  }
  setHeld(next);
  return next;
};

export const useGrowingMap = <K, V>(next: ReadonlyMap<K, V>) => {
  const [held, setHeld] = useState(next);
  if (held === next || covers(held, next, equalDeep)) {
    return held;
  }
  const grown = new Map([...held, ...next]);
  setHeld(grown);
  return grown;
};
