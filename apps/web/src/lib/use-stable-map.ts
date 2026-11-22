import { replaceEqualDeep } from "@tanstack/react-query";
import { useState } from "react";

const sameEntries = <K, V>(held: ReadonlyMap<K, V>, next: ReadonlyMap<K, V>) =>
  held.size === next.size &&
  [...next].every(([key, value]) => {
    const kept = held.get(key);
    return kept !== undefined && replaceEqualDeep(kept, value) === kept;
  });

export const useStableMap = <K, V>(next: ReadonlyMap<K, V>) => {
  const [held, setHeld] = useState(next);
  if (held === next || sameEntries(held, next)) {
    return held;
  }
  setHeld(next);
  return next;
};
