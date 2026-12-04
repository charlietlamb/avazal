import { Button } from "@/components/controls/button";
import { SearchBox } from "@/components/controls/search-box";
import { plusGlyph } from "@/components/icon/glyphs/common-glyphs";
import { Icon } from "@/components/icon/icon";
import { Toolbar } from "@/components/toolbar/toolbar";
import { LogPersonFilter } from "@/features/log/log-person-filter";
import { LogRangeFilter } from "@/features/log/log-range-filter";
import { LogSourceFilter } from "@/features/log/log-source-filter";
import { useLogSearch } from "@/features/log/use-log-search";

export function LogToolbar() {
  const { search, update } = useLogSearch();
  return (
    <Toolbar>
      <SearchBox
        className="mr-1 w-65"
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
