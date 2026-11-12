import { cn } from "@avazal/ui/lib/utils";
import {
  DATE_LABEL,
  DATE_PRESETS,
  type SearchFilters,
  SORT_LABEL,
  SORT_OPTIONS,
} from "@/chat/search/search-filters";
import { FilterMenu } from "@/components/chat/home/filter-menu";
import { ChoiceFilter } from "@/components/chat/search/filters/choice-filter";
import {
  IDLE_TEXT,
  TEXT_MENU_TRIGGER,
} from "@/components/chat/search/filters/filter-chip";
import { FromFilter } from "@/components/chat/search/filters/from-filter";
import { InFilter } from "@/components/chat/search/filters/in-filter";

const SORT_CHOICES = SORT_OPTIONS.map((sort) => ({
  value: sort,
  label: SORT_LABEL[sort],
}));

export function SearchFilterMenus({
  filters,
  onFilters,
}: {
  readonly filters: SearchFilters;
  readonly onFilters: (filters: SearchFilters) => void;
}) {
  const patch = (next: Partial<SearchFilters>) =>
    onFilters({ ...filters, ...next });
  return (
    <div className="flex shrink-0 items-center gap-3.5">
      <FromFilter onChange={(id) => patch({ from: id })} value={filters.from} />
      <InFilter onChange={(id) => patch({ in: id })} value={filters.in} />
      <ChoiceFilter
        empty="Any time"
        label="Date"
        labels={DATE_LABEL}
        onChange={(date) => patch({ date })}
        options={DATE_PRESETS}
        value={filters.date}
      />
      <span aria-hidden="true" className="h-3 w-px shrink-0 bg-hairline" />
      <FilterMenu
        label="Sort"
        onChange={(sort) => patch({ sort })}
        options={SORT_CHOICES}
        trigger={cn(TEXT_MENU_TRIGGER, IDLE_TEXT)}
        value={filters.sort}
      />
    </div>
  );
}
