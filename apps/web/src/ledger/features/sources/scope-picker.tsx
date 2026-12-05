import { cn } from "@avazal/ui/lib/utils";
import { type ReactNode, useState } from "react";
import { SearchBox } from "@/ledger/components/controls/search-box";
import type { ScopeItem } from "@/ledger/features/sources/scope-item";
import { ScopeRow } from "@/ledger/features/sources/scope-row";

export function ScopePicker({
  label,
  noun,
  items,
  disabled,
  action,
  className,
  onToggle,
}: {
  readonly label: string;
  readonly noun: string;
  readonly items: readonly ScopeItem[];
  readonly disabled: boolean;
  readonly action?: ReactNode;
  readonly className?: string;
  readonly onToggle: (item: ScopeItem, selected: boolean) => void;
}) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const shown = needle
    ? items.filter((item) => item.name.toLowerCase().includes(needle))
    : items;
  const picked = items.filter((item) => item.selected).length;
  return (
    <section className={cn("mt-7 flex shrink-0 flex-col", className)}>
      <div className="flex h-9 shrink-0 items-center gap-2">
        <h2 className="font-medium text-ink-muted text-xs/4">{label}</h2>
        <div className="text-ink-faint text-xs/4">
          {picked} of {items.length}
        </div>
        <div className="grow" />
        {action}
        <SearchBox
          aria-label={`Search ${noun}`}
          className="w-55"
          onChange={(event) => setQuery(event.target.value)}
          placeholder={`Search ${noun}`}
          value={query}
        />
      </div>
      <div className="mt-1 flex flex-col gap-0.5 border-border-subtle border-t pt-1.5">
        {shown.map((item) => (
          <ScopeRow
            disabled={disabled}
            item={item}
            key={item.id}
            onToggle={onToggle}
          />
        ))}
        {shown.length === 0 ? (
          <div className="flex h-30 items-center justify-center text-ink-muted text-label/4.5">
            {needle ? `No ${noun} match “${query.trim()}”` : `No ${noun}`}
          </div>
        ) : null}
      </div>
    </section>
  );
}
