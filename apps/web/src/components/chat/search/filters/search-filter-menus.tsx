import {
  DATE_LABEL,
  DATE_PRESETS,
  dateLabel,
  isDatePreset,
  type SearchFilters,
} from "@/chat/search/search-filters";
import { ChoiceFilter } from "@/components/chat/search/filters/choice-filter";
import { FromFilter } from "@/components/chat/search/filters/from-filter";
import { InFilter } from "@/components/chat/search/filters/in-filter";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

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
