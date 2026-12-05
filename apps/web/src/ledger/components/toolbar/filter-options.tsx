import { Input } from "@avazal/ui/components/inputs/input";
import { DropdownMenuCheckboxItem } from "@avazal/ui/components/overlays/dropdown-menu";
import { useId, useState } from "react";
import { searchGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { FilterCheckbox } from "@/ledger/components/toolbar/filter-checkbox";
import type { ToolbarFilter } from "@/ledger/components/toolbar/toolbar-filter";

export function FilterOptions({ filter }: { readonly filter: ToolbarFilter }) {
  const inputId = useId();
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const visible = filter.options.filter((option) =>
    option.label.toLowerCase().includes(needle)
  );
  return (
    <>
      <label
        className="flex h-8.5 shrink-0 items-center gap-2 px-2"
        htmlFor={inputId}
      >
        <Icon className="text-icon" glyph={searchGlyph} size={13} />
        <Input
          aria-label={filter.searchLabel}
          className="text-label/4.5 placeholder:text-ink-faint"
          id={inputId}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => event.stopPropagation()}
          placeholder={filter.searchLabel}
          value={query}
          variant="inline"
        />
      </label>
      {visible.map((option) => {
        const checked = filter.values.includes(option.value);
        return (
          <DropdownMenuCheckboxItem
            checked={checked}
            className={checked ? "text-ink" : "text-ink-body"}
            closeOnClick={false}
            key={option.value}
            leadingIndicator={<FilterCheckbox checked={checked} />}
            onCheckedChange={() => filter.onToggle(option.value)}
          >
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
