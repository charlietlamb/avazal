import { cn } from "@avazal/ui/lib/utils";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { SourceKind } from "@/api/contract/source";
import type { TriggerStatus } from "@/api/contract/trigger";
import { Button } from "@/components/controls/button";
import {
  BUTTON_BASE,
  BUTTON_VARIANT,
} from "@/components/controls/button-styles";
import { SearchBox } from "@/components/controls/search-box";
import { plusGlyph } from "@/components/icon/glyphs/common-glyphs";
import { Icon } from "@/components/icon/icon";
import {
  FilterChip,
  type FilterOption,
} from "@/components/toolbar/filter-chip";
import { Toolbar } from "@/components/toolbar/toolbar";
import { SOURCE_KIND_LABEL } from "@/features/sources/source-kind-label";
import { useTriggersSearch } from "@/features/triggers/use-triggers-search";
import { triggerEventsOptions } from "@/queries/trigger-queries";

type StatusFilter = TriggerStatus | "any";

const STATUS_OPTIONS: readonly FilterOption<StatusFilter>[] = [
  { value: "any", label: "Any" },
  { value: "on", label: "On" },
  { value: "failing", label: "Failing" },
  { value: "paused", label: "Paused" },
];

export function TriggersToolbar() {
  const { search, update, clear } = useTriggersSearch();
  const { data: events } = useSuspenseQuery(triggerEventsOptions());
  const sources = [...new Set(events.items.map((event) => event.source))];
  const sourceOptions: readonly FilterOption<string>[] = [
    { value: "all", label: "All" },
    ...sources.map((kind) => ({
      value: kind,
      label: SOURCE_KIND_LABEL[kind as SourceKind],
    })),
  ];
  return (
    <Toolbar>
      <SearchBox
        className="mr-1 w-65"
        onChange={(event) =>
          update({ q: event.target.value || undefined }, true)
        }
        placeholder="Search triggers"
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
      <FilterChip
        label="Source"
        onValueChange={(source) =>
          update({ source: source === "all" ? undefined : source })
        }
        options={sourceOptions}
        value={search.source ?? "all"}
      />
      <Button
        className="px-2 text-xs/4"
        onClick={() => clear()}
        variant="ghost"
      >
        <Icon className="text-icon" glyph={plusGlyph} size={12} />
        Filter
      </Button>
      <Link
        className={cn(BUTTON_BASE, BUTTON_VARIANT.primary, "ml-auto")}
        to="/triggers/new"
      >
        <Icon glyph={plusGlyph} size={12} />
        New trigger
      </Link>
    </Toolbar>
  );
}
