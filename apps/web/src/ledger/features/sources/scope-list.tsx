import { cn } from "@avazal/ui/lib/utils";
import { useState } from "react";
import { SearchBox } from "@/ledger/components/controls/search-box";
import { ScopeBulkRow } from "@/ledger/features/sources/scope-bulk-row";
import type { ScopeItem } from "@/ledger/features/sources/scope-item";
import { ScopeRow } from "@/ledger/features/sources/scope-row";
import { bulkOf } from "@/ledger/features/sources/scope-selection";

export function ScopeList({
  noun,
  items,
  chosen,
  disabled,
  dense = false,
  onToggle,
}: {
  readonly noun: string;
  readonly items: readonly ScopeItem[];
  readonly chosen: ReadonlySet<string>;
  readonly disabled: boolean;
  readonly dense?: boolean;
  readonly onToggle: (ids: readonly string[], selected: boolean) => void;
}) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const shown = needle
    ? items.filter((item) => item.name.toLowerCase().includes(needle))
    : items;
  const bulk = bulkOf(shown, chosen);
  return (
    <>
      <SearchBox
        aria-label={`Search ${noun}`}
        className="h-8 shrink-0 rounded-md"
        onChange={(event) => setQuery(event.target.value)}
        placeholder={`Search ${noun}`}
        value={query}
      />
      <div className="flex shrink-0 flex-col">
        <ScopeBulkRow
          check={bulk.check}
          dense={dense}
          disabled={disabled || bulk.total === 0}
          label={needle ? `Select ${bulk.total} matching` : "Select all"}
          meta={`${bulk.picked} of ${bulk.total}`}
          onToggle={(selected) => onToggle(bulk.ids, selected)}
        />
        <div
          className={cn(
            "flex shrink-0 flex-col gap-0.5 overflow-y-auto pt-0.5",
            dense ? "max-h-63" : "h-54"
          )}
        >
          {shown.map((item) => (
            <ScopeRow
              dense={dense}
              disabled={disabled}
              item={{ ...item, selected: chosen.has(item.id) }}
              key={item.id}
              onToggle={({ id }, selected) => onToggle([id], selected)}
            />
          ))}
          {shown.length === 0 ? (
            <div
              className={cn(
                "flex shrink-0 items-center justify-center text-ink-muted text-label/4.5",
                dense ? "h-18" : "h-30"
              )}
            >
              {needle ? `No ${noun} match “${query.trim()}”` : `No ${noun}`}
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}
