import { SearchBox } from "@/ledger/components/controls/search-box";
import { AddFilterMenu } from "@/ledger/components/toolbar/add-filter-menu";
import { FilterPill } from "@/ledger/components/toolbar/filter-pill";
import { Toolbar } from "@/ledger/components/toolbar/toolbar";
import { LogRangeFilter } from "@/ledger/features/log/log-range-filter";
import { LogViewToggle } from "@/ledger/features/log/log-view-toggle";
import { useLogFilters } from "@/ledger/features/log/use-log-filters";

export function LogToolbar({
  onQueryChange,
  query,
}: {
  readonly onQueryChange: (value: string) => void;
  readonly query: string;
}) {
  const filters = useLogFilters();
  return (
    <Toolbar className="max-sm:h-auto max-sm:flex-wrap max-sm:gap-y-2 max-sm:py-2">
      <SearchBox
        className="mr-1 w-65 max-sm:mr-0 max-sm:w-full"
        onChange={(event) => onQueryChange(event.target.value)}
        placeholder="Search events"
        value={query}
      />
      {filters
        .filter((filter) => filter.values.length > 0)
        .map((filter) => (
          <FilterPill filter={filter} key={filter.label} />
        ))}
      <AddFilterMenu filters={filters} />
      <div className="grow basis-0" />
      <LogViewToggle />
      <LogRangeFilter />
    </Toolbar>
  );
}
