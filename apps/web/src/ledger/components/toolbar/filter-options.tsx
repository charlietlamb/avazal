import { DropdownMenuCheckboxItem } from "@avazal/ui/components/overlays/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { useState } from "react";
import { searchGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { FilterCheckbox } from "@/ledger/components/toolbar/filter-checkbox";
import type { ToolbarFilter } from "@/ledger/components/toolbar/toolbar-filter";

export function FilterOptions({ filter }: { readonly filter: ToolbarFilter }) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const visible = filter.options.filter((option) =>
    option.label.toLowerCase().includes(needle)
  );
  return (
    <>
      <label className="flex h-8.5 shrink-0 items-center gap-2 px-2">
        <Icon className="text-icon" glyph={searchGlyph} size={13} />
        <input
          aria-label={filter.searchLabel}
          className="min-w-0 grow bg-transparent text-ink text-label/4.5 outline-none placeholder:text-ink-faint"
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => event.stopPropagation()}
          placeholder={filter.searchLabel}
          value={query}
        />
      </label>
      {visible.map((option) => {
        const checked = filter.values.includes(option.value);
        return (
          <DropdownMenuCheckboxItem
            checked={checked}
            className={cn(
              "h-8 shrink-0 gap-2.5 rounded-sm text-label/4.5 outline-none",
              checked ? "text-ink" : "text-ink-body"
            )}
            closeOnClick={false}
            indicator={null}
            key={option.value}
            onCheckedChange={() => filter.onToggle(option.value)}
          >
            <FilterCheckbox checked={checked} />
            {option.icon}
            <span className="truncate">{option.label}</span>
          </DropdownMenuCheckboxItem>
        );
      })}
      {visible.length === 0 ? (
        <div className="flex h-8 items-center px-2 text-ink-faint text-label/4.5">
          No matches
        </div>
      ) : null}
    </>
  );
}
