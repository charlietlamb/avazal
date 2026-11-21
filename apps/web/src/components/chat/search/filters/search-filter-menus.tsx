import type { SearchSort } from "@avazal/schema/chat/api/search";
import { cn } from "@avazal/ui/lib/utils";
import {
  DATE_LABEL,
  DATE_PRESETS,
  dateLabel,
  isDatePreset,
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
import { useChatDirectory } from "@/components/chat/shell/chat-context";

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
  const { now } = useChatDirectory();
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
        shown={filters.date === null ? null : dateLabel(filters.date, now)}
        value={
          filters.date !== null && isDatePreset(filters.date)
            ? filters.date
            : null
        }
      />
    </div>
  );
}

export function SearchSortMenu({
  onSort,
  sort,
}: {
  readonly onSort: (sort: SearchSort) => void;
  readonly sort: SearchSort;
}) {
  return (
    <FilterMenu
      label="Sort"
      onChange={onSort}
      options={SORT_CHOICES}
      trigger={cn(TEXT_MENU_TRIGGER, IDLE_TEXT)}
      value={sort}
    />
  );
}
