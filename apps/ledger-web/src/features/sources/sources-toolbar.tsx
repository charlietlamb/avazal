import type { SourceStatus } from "@/api/contract/source";
import { Button } from "@/components/controls/button";
import { SearchBox } from "@/components/controls/search-box";
import { plusGlyph } from "@/components/icon/glyphs/common-glyphs";
import { Icon } from "@/components/icon/icon";
import { STATUS_LABEL } from "@/components/status/status-label";
import {
  FilterChip,
  type FilterOption,
} from "@/components/toolbar/filter-chip";
import { Toolbar } from "@/components/toolbar/toolbar";
import { ViewToggle } from "@/components/toolbar/view-toggle";
import { useSourcesSearch } from "@/features/sources/use-sources-search";

type StatusFilter = SourceStatus | "any";

const STATUS_OPTIONS: readonly FilterOption<StatusFilter>[] = [
  { value: "any", label: "Any" },
  { value: "live", label: STATUS_LABEL.live },
  { value: "disconnected", label: STATUS_LABEL.disconnected },
  { value: "waiting", label: STATUS_LABEL.waiting },
];

export function SourcesToolbar() {
  const { search, update } = useSourcesSearch();
  return (
    <Toolbar>
      <SearchBox
        className="mr-1 w-65"
        onChange={(event) =>
          update({ q: event.target.value || undefined }, true)
        }
        placeholder="Search sources"
        value={search.q ?? ""}
      />
      <FilterChip<StatusFilter>
        label="Status"
        onValueChange={(status) =>
          update({ status: status === "any" ? undefined : status })
        }
        options={STATUS_OPTIONS}
        value={search.status ?? "any"}
      />
      <ViewToggle
        className="mr-1 ml-auto"
        onValueChange={(view) => update({ view })}
        value={search.view ?? "list"}
      />
      <Button onClick={() => update({ add: true })} variant="primary">
        <Icon glyph={plusGlyph} size={12} />
        Add source
      </Button>
    </Toolbar>
  );
}
