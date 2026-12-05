import { Button } from "@/ledger/components/controls/button";
import { SearchBox } from "@/ledger/components/controls/search-box";
import { plusGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { Toolbar } from "@/ledger/components/toolbar/toolbar";
import { LogPersonFilter } from "@/ledger/features/log/log-person-filter";
import { LogRangeFilter } from "@/ledger/features/log/log-range-filter";
import { LogSourceFilter } from "@/ledger/features/log/log-source-filter";
import { useLogSearch } from "@/ledger/features/log/use-log-search";

export function LogToolbar() {
  const { search, update } = useLogSearch();
  return (
    <Toolbar className="max-sm:h-auto max-sm:flex-wrap max-sm:gap-y-2 max-sm:py-2">
      <SearchBox
        className="mr-1 w-65 max-sm:mr-0 max-sm:w-full"
        onChange={(event) =>
          update({ q: event.target.value || undefined }, true)
        }
        placeholder="Search events"
        value={search.q ?? ""}
      />
      <LogSourceFilter />
      <LogPersonFilter />
      <Button className="px-2 text-xs/4" variant="ghost">
        <Icon className="text-icon" glyph={plusGlyph} size={12} />
        Filter
      </Button>
      <div className="grow basis-0" />
      <LogRangeFilter />
    </Toolbar>
  );
}
