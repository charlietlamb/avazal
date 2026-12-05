import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { Button } from "@/ledger/components/controls/button";
import { plusGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";

import { FilterOptions } from "@/ledger/components/toolbar/filter-options";
import {
  FILTER_POPUP,
  type ToolbarFilter,
} from "@/ledger/components/toolbar/toolbar-filter";

export function AddFilterMenu({
  filters,
}: {
  readonly filters: readonly ToolbarFilter[];
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            className="px-2 text-xs/4 data-popup-open:bg-alpha-4 data-popup-open:text-ink"
            variant="ghost"
          >
            <Icon className="text-icon" glyph={plusGlyph} size={12} />
            Filter
          </Button>
        }
      />
      <DropdownMenuContent align="start" className="w-55 p-1" look="compact">
        {filters.map((filter) => (
          <DropdownMenuSub key={filter.label}>
            <DropdownMenuSubTrigger density="compact">
              <Icon className="text-icon" glyph={filter.glyph} size={14} />
              <span className="grow">{filter.label}</span>
              {filter.values.length > 0 ? (
                <span className="text-ink-faint text-xs/4 tabular-nums">
                  {filter.values.length}
                </span>
              ) : null}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className={FILTER_POPUP}>
              <FilterOptions filter={filter} />
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
