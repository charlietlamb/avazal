import type { ScopeItem } from "@/ledger/features/sources/scope-item";
import { useToggleSet } from "@/ledger/lib/use-toggle-set";

export function useScopeChoice(items: readonly ScopeItem[]) {
  const { set, toggle } = useToggleSet(
    items.filter((item) => item.selected).map(({ id }) => id)
  );
  return {
    chosen: set,
    toggle: (item: ScopeItem, selected: boolean) => toggle(item.id, selected),
  };
}
