import { useState } from "react";
import { Button } from "@/ledger/components/controls/button";
import { SearchBox } from "@/ledger/components/controls/search-box";
import type { ScopeItem } from "@/ledger/features/sources/scope-item";
import { ScopeRow } from "@/ledger/features/sources/scope-row";

export function ScopeChooser({
  noun,
  items,
  confirmLabel,
  disabled,
  pending,
  onSave,
  onLater,
}: {
  readonly noun: string;
  readonly items: readonly ScopeItem[];
  readonly confirmLabel: string;
  readonly disabled: boolean;
  readonly pending: boolean;
  readonly onSave: (ids: readonly string[]) => void;
  readonly onLater: () => void;
}) {
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState(
    () => new Set(items.filter((item) => item.selected).map(({ id }) => id))
  );
  const needle = query.trim().toLowerCase();
  const shown = needle
    ? items.filter((item) => item.name.toLowerCase().includes(needle))
    : items;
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
  return (
    <>
      <SearchBox
        aria-label={`Search ${noun}`}
        className="h-8 rounded-md"
        onChange={(event) => setQuery(event.target.value)}
        placeholder={`Search ${noun}`}
        value={query}
      />
      <div className="flex h-63 shrink-0 flex-col gap-0.5 overflow-y-auto">
        {shown.map((item) => (
          <ScopeRow
            disabled={disabled || pending}
            item={{ ...item, selected: chosen.has(item.id) }}
            key={item.id}
            onToggle={toggle}
          />
        ))}
        {shown.length === 0 ? (
          <div className="flex h-30 shrink-0 items-center justify-center text-ink-muted text-label/4.5">
            {needle ? `No ${noun} match “${query.trim()}”` : `No ${noun}`}
          </div>
        ) : null}
      </div>
      <div className="flex items-center gap-2 border-border-subtle border-t pt-3">
        <div className="grow text-ink-faint text-xs/4">
          {chosen.size} of {items.length}
        </div>
        <Button onClick={onLater} variant="ghost">
          Later
        </Button>
        <Button
          disabled={disabled || pending}
          onClick={() => onSave([...chosen])}
          variant="primary"
        >
          {confirmLabel}
        </Button>
      </div>
    </>
  );
}
