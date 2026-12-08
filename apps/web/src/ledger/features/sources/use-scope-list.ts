import { type KeyboardEvent, useState } from "react";
import type { ScopeItem } from "@/ledger/features/sources/scope-item";
import {
  isSearching,
  searchScopes,
} from "@/ledger/features/sources/scope-search";

export function useScopeList({
  items,
  chosen,
  disabled,
  onToggle,
}: {
  readonly items: readonly ScopeItem[];
  readonly chosen: ReadonlySet<string>;
  readonly disabled: boolean;
  readonly onToggle: (ids: readonly string[], selected: boolean) => void;
}) {
  const [query, setQuery] = useState("");
  const [highlighted, highlight] = useState("");
  const shown = searchScopes(items, query);
  const toggle = (id: string) => onToggle([id], !chosen.has(id));
  const spaceToggles = items.every(({ name }) => !name.includes(" "));
  const onKeyDown = (event: KeyboardEvent) => {
    if (
      event.key === " " &&
      spaceToggles &&
      !disabled &&
      shown.some(({ id }) => id === highlighted)
    ) {
      event.preventDefault();
      toggle(highlighted);
    }
  };
  return {
    highlight,
    highlighted,
    onKeyDown,
    query,
    searching: isSearching(query),
    setQuery,
    shown,
    toggle,
  };
}
