import {
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { Button } from "@/ledger/components/controls/button";
import { plusGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { Menu } from "@/ledger/components/menu/menu";
import { MENU_ROW } from "@/ledger/components/menu/menu-row";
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
    <Menu>
      <Menu.Trigger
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
      <Menu.Popup align="start" className="w-55 p-1">
        {filters.map((filter) => (
          <DropdownMenuSub key={filter.label}>
            <DropdownMenuSubTrigger className={MENU_ROW}>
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
      </Menu.Popup>
    </Menu>
  );
}
