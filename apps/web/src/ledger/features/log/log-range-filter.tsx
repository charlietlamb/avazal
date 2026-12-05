import type { TimeRange } from "@/ledger/api/contract/pending-operations";
import { chevronDownGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import {
  FilterChip,
  type FilterOption,
} from "@/ledger/components/toolbar/filter-chip";
import { DEFAULT_RANGE } from "@/ledger/features/log/log-search";
import { useLogSearch } from "@/ledger/features/log/use-log-search";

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
