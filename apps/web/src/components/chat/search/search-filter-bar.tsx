import type { SearchCounts, SearchType } from "@avazal/schema/chat-search-api";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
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
import { ChoiceFilter } from "@/components/chat/search/choice-filter";
import { ChoiceItem } from "@/components/chat/search/choice-item";
import { CHIP } from "@/components/chat/search/filter-chip";
import { FromFilter } from "@/components/chat/search/from-filter";
import { InFilter } from "@/components/chat/search/in-filter";
import { SearchTypeMenu } from "@/components/chat/search/search-type-menu";
import { ChevronIcon } from "@/components/mail/nav-icons";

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
    <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto px-6 py-3">
      <SearchTypeMenu counts={counts} onChange={onType} type={type} />
      <span className="h-4 w-px shrink-0 bg-border" />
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
      <button
        aria-pressed={filters.threads}
        className={cn(
          CHIP,
          "px-2.5 hover:bg-alpha-4",
          filters.threads && "bg-chip"
        )}
        onClick={() => patch({ threads: !filters.threads })}
        type="button"
      >
        Threads only
      </button>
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
      <span className="flex-1" />
      <span className="flex shrink-0 items-center gap-1.5 text-xs leading-4">
        <span className="text-ink-muted tabular-nums">
          {resultsLabel(counts[type])} · Sorted by
        </span>
        <DropdownMenu>
          <DropdownMenuTrigger className="flex items-center gap-1.5 rounded-xs font-medium text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring/30">
            {SORT_LABEL[filters.sort]}
            <ChevronIcon className="text-ink-faint" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-40">
            {SORT_OPTIONS.map((sort) => (
              <ChoiceItem
                checked={sort === filters.sort}
                key={sort}
                label={SORT_LABEL[sort]}
                onPick={() => patch({ sort })}
              />
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </span>
    </div>
  );
}
