import type { SearchCounts, SearchType } from "@avazal/schema/chat-search-api";
import {
  Toolbar,
  ToolbarDivider,
  ToolbarSpacer,
} from "@avazal/ui/components/toolbar";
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
} from "@/chat/search-filters";
import { resultsLabel } from "@/chat/search-format";
import { SortMenu } from "@/components/chat/home/sort-menu";
import { TogglePill } from "@/components/chat/home/toggle-pill";
import { ChoiceFilter } from "@/components/chat/search/choice-filter";
import { FromFilter } from "@/components/chat/search/from-filter";
import { InFilter } from "@/components/chat/search/in-filter";
import { SearchTypeMenu } from "@/components/chat/search/search-type-menu";

const SORT_CHOICES = SORT_OPTIONS.map((sort) => ({
  value: sort,
  label: SORT_LABEL[sort],
}));

export function SearchFilterBar({
  counts,
  filters,
  onFilters,
  onType,
  type,
}: {
  readonly counts: SearchCounts;
  readonly filters: SearchFilters;
  readonly onFilters: (filters: SearchFilters) => void;
  readonly onType: (type: SearchType) => void;
  readonly type: SearchType;
}) {
  const patch = (next: Partial<SearchFilters>) =>
    onFilters({ ...filters, ...next });
  return (
    <Toolbar className="py-3">
      <SearchTypeMenu counts={counts} onChange={onType} type={type} />
      <ToolbarDivider />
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
          !isFiltered(filters) && "invisible"
        )}
        onClick={() => onFilters(clearFilters(filters))}
        type="button"
      >
        Reset
      </button>
      <ToolbarSpacer />
      <SortMenu
        label={`${resultsLabel(counts[type])} · Sorted by`}
        onChange={(sort) => patch({ sort })}
        options={SORT_CHOICES}
        value={filters.sort}
      />
    </Toolbar>
  );
}
