import { useState } from "react";
import type { ScopeItem } from "@/ledger/features/sources/scope-item";
import { withToggled } from "@/ledger/features/sources/scope-selection";

export function useScopeChoice(items: readonly ScopeItem[]) {
  const [chosen, setChosen] = useState<ReadonlySet<string>>(
    () => new Set(items.filter((item) => item.selected).map(({ id }) => id))
  );
  return {
    chosen,
    toggle: (ids: readonly string[], selected: boolean) =>
      setChosen((current) => withToggled(current, ids, selected)),
  };
}
