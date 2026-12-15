import { cn } from "@avazal/ui/lib/utils";
import { Menu as BaseMenu } from "@base-ui/react/menu";
import { useState } from "react";
import { SearchBox } from "@/ledger/components/controls/search-box";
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
      <SearchBox
        aria-label={filter.searchLabel}
        look="menu"
        onKeyDown={(event) => event.stopPropagation()}
        onValue={setQuery}
        placeholder={filter.searchLabel}
        value={query}
      />
      {visible.map((option) => {
        const checked = filter.values.includes(option.value);
        return (
          <BaseMenu.CheckboxItem
            checked={checked}
            className={cn(
              "flex h-8 shrink-0 cursor-default items-center gap-2.5 rounded-sm px-2 text-label/4.5 outline-none data-highlighted:bg-menu-selected",
              checked ? "text-ink" : "text-ink-body"
            )}
            closeOnClick={false}
            key={option.value}
            onCheckedChange={() => filter.onToggle(option.value)}
          >
            <FilterCheckbox checked={checked} />
            {option.icon}
            <span className="truncate">{option.label}</span>
          </BaseMenu.CheckboxItem>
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
