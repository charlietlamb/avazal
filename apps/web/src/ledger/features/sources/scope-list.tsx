import {
  Command,
  CommandInput,
  CommandList,
} from "@avazal/ui/components/ui/dialog/command";
import { cn } from "@avazal/ui/lib/utils";
import {
  SEARCH_BOX,
  SEARCH_INPUT,
} from "@/ledger/components/controls/search-box";
import { searchGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { ScopeBulkRow } from "@/ledger/features/sources/scope-bulk-row";
import type { ScopeItem } from "@/ledger/features/sources/scope-item";
import { ScopeRow } from "@/ledger/features/sources/scope-row";
import { bulkOf } from "@/ledger/features/sources/scope-selection";
import { useScopeList } from "@/ledger/features/sources/use-scope-list";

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
  const list = useScopeList({ items, chosen, disabled, onToggle });
  const bulk = bulkOf(list.shown, chosen);
  return (
    <Command
      className="contents"
      loop
      onKeyDown={list.onKeyDown}
      onValueChange={list.highlight}
      shouldFilter={false}
      value={list.highlighted}
    >
      <CommandInput
        aria-label={`Search ${noun}`}
        className={SEARCH_INPUT}
        icon={<Icon className="text-icon" glyph={searchGlyph} size={13} />}
        onValueChange={list.setQuery}
        placeholder={`Search ${noun}`}
        value={list.query}
        wrapperClassName={cn(SEARCH_BOX, "h-8 rounded-md border-0")}
      />
      <div className="flex shrink-0 flex-col">
        <ScopeBulkRow
          check={bulk.check}
          dense={dense}
          disabled={disabled || bulk.total === 0}
          label={
            list.searching ? `Select ${bulk.total} matching` : "Select all"
          }
          meta={`${bulk.picked} of ${bulk.total}`}
          onToggle={(selected) => onToggle(bulk.ids, selected)}
        />
        <CommandList
          className={cn("pt-0.5", dense ? "max-h-63" : "h-54 max-h-none")}
        >
          {list.shown.map((item) => (
            <ScopeRow
              dense={dense}
              disabled={disabled}
              item={{ ...item, selected: chosen.has(item.id) }}
              key={item.id}
              onToggle={() => list.toggle(item.id)}
            />
          ))}
          {list.shown.length === 0 ? (
            <div
              className={cn(
                "flex items-center justify-center text-ink-muted text-label/4.5",
                dense ? "h-18" : "h-30"
              )}
            >
              {list.searching
                ? `No ${noun} match “${list.query.trim()}”`
                : `No ${noun}`}
            </div>
          ) : null}
        </CommandList>
      </div>
    </Command>
  );
}
