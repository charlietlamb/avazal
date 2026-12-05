import type { ReactNode } from "react";
import type { SourceStatus } from "@/ledger/api/contract/source";
import { Button } from "@/ledger/components/controls/button";
import { SearchBox } from "@/ledger/components/controls/search-box";
import { plusGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { STATUS_LABEL } from "@/ledger/components/status/status-label";
import {
  FilterChip,
  type FilterOption,
} from "@/ledger/components/toolbar/filter-chip";
import { Toolbar } from "@/ledger/components/toolbar/toolbar";
import { ViewToggle } from "@/ledger/components/toolbar/view-toggle";
import { useSourcesSearch } from "@/ledger/features/sources/use-sources-search";

type StatusFilter = SourceStatus | "any";

const STATUS_OPTIONS: readonly FilterOption<StatusFilter>[] = [
  { value: "any", label: "Any" },
  { value: "live", label: STATUS_LABEL.live },
  { value: "disconnected", label: STATUS_LABEL.disconnected },
  { value: "waiting", label: STATUS_LABEL.waiting },
];

export function SourcesToolbar({ children }: { readonly children: ReactNode }) {
  const { search, update } = useSourcesSearch();
  return (
    <Toolbar className="h-auto min-h-14 flex-wrap py-2 pr-3 pl-3 sm:pr-4 sm:pl-6">
      <SearchBox
        className="mr-1 w-full min-w-0 sm:w-65"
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
      <div className="flex w-full flex-wrap items-center justify-end gap-1.5 sm:w-auto">
        <Button
          onClick={() => update({ add: true })}
          variant={children ? "outline" : "primary"}
        >
          <Icon glyph={plusGlyph} size={12} />
          Add source
        </Button>
        {children}
      </div>
    </Toolbar>
  );
}
