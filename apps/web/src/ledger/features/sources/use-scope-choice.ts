import { useState } from "react";
import type { ScopeItem } from "@/ledger/features/sources/scope-item";

export function useScopeChoice(items: readonly ScopeItem[]) {
  const [chosen, setChosen] = useState<ReadonlySet<string>>(
    () => new Set(items.filter((item) => item.selected).map(({ id }) => id))
  );
  const toggle = (item: ScopeItem, selected: boolean) =>
    setChosen((current) => {
      const next = new Set(current);
      if (selected) {
        next.add(item.id);
      } else {
        next.delete(item.id);
      }
      return next;
    });
  return { chosen, toggle };
}
