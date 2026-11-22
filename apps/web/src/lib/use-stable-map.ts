import { replaceEqualDeep } from "@tanstack/react-query";
import { useState } from "react";

const covers = <K, V>(held: ReadonlyMap<K, V>, next: ReadonlyMap<K, V>) =>
  [...next].every(([key, value]) => {
    const kept = held.get(key);
    return kept !== undefined && replaceEqualDeep(kept, value) === kept;
  });

export const useStableMap = <K, V>(next: ReadonlyMap<K, V>) => {
  const [held, setHeld] = useState(next);
  if (held === next || (held.size === next.size && covers(held, next))) {
    return held;
  }
  setHeld(next);
  return next;
};

export const useGrowingMap = <K, V>(next: ReadonlyMap<K, V>) => {
  const [held, setHeld] = useState(next);
  if (held === next || covers(held, next)) {
    return held;
  }
  const grown = new Map([...held, ...next]);
  setHeld(grown);
  return grown;
};
