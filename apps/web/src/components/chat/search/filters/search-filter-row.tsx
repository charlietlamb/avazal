import { cn } from "@avazal/ui/lib/utils";
import {
  clearFilters,
  DATE_LABEL,
  DATE_PRESETS,
  HAS_LABEL,
  HAS_OPTIONS,
  isFiltered,
  type SearchFilters,
  SORT_LABEL,
  SORT_OPTIONS,
} from "@/chat/search/search-filters";
import { SortMenu } from "@/components/chat/home/sort-menu";
import { TogglePill } from "@/components/chat/home/toggle-pill";
import { ChoiceFilter } from "@/components/chat/search/filters/choice-filter";
import { FromFilter } from "@/components/chat/search/filters/from-filter";
import { InFilter } from "@/components/chat/search/filters/in-filter";

const SORT_CHOICES = SORT_OPTIONS.map((sort) => ({
  value: sort,
  label: SORT_LABEL[sort],
}));

export function SearchFilterRow({
  filters,
  onFilters,
}: {
  readonly filters: SearchFilters;
  readonly onFilters: (filters: SearchFilters) => void;
}) {
  const patch = (next: Partial<SearchFilters>) =>
    onFilters({ ...filters, ...next });
  return (
    <div className="no-scrollbar flex h-11 shrink-0 items-center gap-1.5 overflow-x-auto px-4.5">
      <InFilter onChange={(id) => patch({ in: id })} value={filters.in} />
      <FromFilter onChange={(id) => patch({ from: id })} value={filters.from} />
      <ChoiceFilter
        label="Date"
        labels={DATE_LABEL}
        onChange={(date) => patch({ date })}
        options={DATE_PRESETS}
        value={filters.date}
      />
      <ChoiceFilter
        label="Has"
        labels={HAS_LABEL}
        onChange={(has) => patch({ has })}
        options={HAS_OPTIONS}
        value={filters.has}
      />
      <TogglePill
        label="Threads only"
        on={filters.threads}
        onChange={(threads) => patch({ threads })}
      />
      <button
        className={cn(
          "shrink-0 px-1.5 font-medium text-ink-muted text-xs leading-4 outline-none hover:text-ink focus-visible:text-ink",
          !isFiltered(filters) && "hidden"
        )}
        onClick={() => onFilters(clearFilters(filters))}
        type="button"
      >
        Reset
      </button>
      <span className="flex-1" />
      <SortMenu
        label="Sorted by"
        onChange={(sort) => patch({ sort })}
        options={SORT_CHOICES}
        value={filters.sort}
      />
    </div>
  );
}
