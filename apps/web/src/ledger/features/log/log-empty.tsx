import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { cn } from "@avazal/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Button } from "@/ledger/components/controls/button";
import {
  BUTTON_BASE,
  BUTTON_VARIANT,
} from "@/ledger/components/controls/button-styles";
import { LogEmptyArt } from "@/ledger/features/log/log-empty-art";
import { useLogSearch } from "@/ledger/features/log/use-log-search";
import { sourcesOptions } from "@/ledger/queries/source-queries";

const TITLES = {
  filtered: "No events match these filters",
  setup: "No sources connected yet",
  quiet: "No events in this date range",
} as const;

export function LogEmpty({
  onClearFilters,
}: {
  readonly onClearFilters: () => void;
}) {
  const { search, update } = useLogSearch();
  const filtered = Boolean(
    search.q || search.sources?.length || search.people?.length
  );
  const sources = useQuery({
    ...sourcesOptions(),
    enabled: !filtered,
  });
  let kind: keyof typeof TITLES = "quiet";
  if (filtered) {
    kind = "filtered";
  } else if (sources.isSuccess && sources.data.items.length === 0) {
    kind = "setup";
  }

  return (
    <EmptyState
      className="justify-center-safe basis-0 overflow-y-auto py-6"
      variant="art"
    >
      <LogEmptyArt kind={kind} />
      <EmptyState.Title className="font-semibold text-ink text-title">
        {TITLES[kind]}
      </EmptyState.Title>
      <EmptyState.Actions>
        {kind === "filtered" && (
          <Button onClick={onClearFilters} variant="outline">
            Clear filters
          </Button>
        )}
        {kind === "setup" && (
          <Link
            className={cn(BUTTON_BASE, BUTTON_VARIANT.primary)}
            search={{ view: "grid" }}
            to="/sources"
          >
            Connect a source
          </Link>
        )}
        {kind === "quiet" && search.range !== "month" && (
          <Button onClick={() => update({ range: "month" })} variant="outline">
            Show this month
          </Button>
        )}
      </EmptyState.Actions>
    </EmptyState>
  );
}
