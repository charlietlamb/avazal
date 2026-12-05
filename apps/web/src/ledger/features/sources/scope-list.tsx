import { useState } from "react";
import { SearchBox } from "@/ledger/components/controls/search-box";
import type { ScopeItem } from "@/ledger/features/sources/scope-item";
import { ScopeRow } from "@/ledger/features/sources/scope-row";

export function ScopeList({
  noun,
  items,
  chosen,
  disabled,
  onToggle,
}: {
  readonly noun: string;
  readonly items: readonly ScopeItem[];
  readonly chosen: ReadonlySet<string>;
  readonly disabled: boolean;
  readonly onToggle: (item: ScopeItem, selected: boolean) => void;
}) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const shown = needle
    ? items.filter((item) => item.name.toLowerCase().includes(needle))
    : items;
  return (
    <>
      <SearchBox
        aria-label={`Search ${noun}`}
        className="h-8 shrink-0 rounded-md"
        onChange={(event) => setQuery(event.target.value)}
        placeholder={`Search ${noun}`}
        value={query}
      />
      <div className="flex h-63 shrink-0 flex-col gap-0.5 overflow-y-auto">
        {shown.map((item) => (
          <ScopeRow
            disabled={disabled}
            item={{ ...item, selected: chosen.has(item.id) }}
            key={item.id}
            onToggle={onToggle}
          />
        ))}
        {shown.length === 0 ? (
          <div className="flex h-30 shrink-0 items-center justify-center text-ink-muted text-label/4.5">
            {needle ? `No ${noun} match “${query.trim()}”` : `No ${noun}`}
          </div>
        ) : null}
      </div>
    </>
  );
}
