import { Button } from "@/ledger/components/controls/button";
import { IconButton } from "@/ledger/components/controls/icon-button";
import { closeGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Menu } from "@/ledger/components/menu/menu";
import { FilterOptions } from "@/ledger/components/toolbar/filter-options";
import {
  FILTER_POPUP,
  filterSummary,
  type ToolbarFilter,
} from "@/ledger/components/toolbar/toolbar-filter";

export function FilterPill({ filter }: { readonly filter: ToolbarFilter }) {
  return (
    <div className="flex h-7 shrink-0 items-center rounded-compact bg-chip">
      <Menu>
        <Menu.Trigger
          render={
            <Button
              className="rounded-r-none bg-transparent pr-1.5 hover:bg-alpha-4"
              variant="chip"
            >
              {filter.label}
              <span className="max-w-48 truncate font-medium text-ink">
                {filterSummary(filter)}
              </span>
            </Button>
          }
        />
        <Menu.Popup align="start" alignOffset={-2} className={FILTER_POPUP}>
          <FilterOptions filter={filter} />
        </Menu.Popup>
      </Menu>
      <IconButton
        aria-label={`Clear ${filter.label.toLowerCase()} filter`}
        className="w-6.5 rounded-l-none text-ink-faint hover:bg-alpha-4 hover:text-ink"
        glyph={closeGlyph}
        onClick={filter.onClear}
        size={12}
      />
    </div>
  );
}
