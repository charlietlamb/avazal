import type { TimeRange } from "@/api/contract/operations";
import { chevronDownGlyph } from "@/components/icon/glyphs/common-glyphs";
import { Icon } from "@/components/icon/icon";
import {
  FilterChip,
  type FilterOption,
} from "@/components/toolbar/filter-chip";
import { DEFAULT_RANGE } from "@/features/log/log-search";
import { useLogSearch } from "@/features/log/use-log-search";

const RANGES: readonly FilterOption<TimeRange>[] = [
  { value: "today", label: "Today" },
  { value: "week", label: "This week" },
  { value: "month", label: "This month" },
];

export function LogRangeFilter() {
  const { search, update } = useLogSearch();
  return (
    <FilterChip
      onValueChange={(range) => update({ range })}
      options={RANGES}
      value={search.range ?? DEFAULT_RANGE}
      variant="outline"
    >
      <Icon className="text-icon" glyph={chevronDownGlyph} size={12} />
    </FilterChip>
  );
}
