import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { Button } from "@/ledger/components/controls/button";
import { ChainsEmptyArt } from "@/ledger/features/chains/chains-empty-art";
import { DEFAULT_RANGE } from "@/ledger/features/chains/filter-chains";
import { useChainsSearch } from "@/ledger/features/chains/use-chains-search";

const RANGE_TITLE = {
  today: "No chains today",
  week: "No chains this week",
  month: "No chains this month",
} as const;

export function ChainsEmpty() {
  const { search, update } = useChainsSearch();
  const range = search.range ?? DEFAULT_RANGE;
  const filtered = Boolean(search.q || search.state || search.person);
  return (
    <EmptyState
      className="justify-center-safe grow basis-0 overflow-y-auto py-6"
      variant="art"
    >
      <ChainsEmptyArt />
      <EmptyState.Title className="font-semibold text-ink text-title">
        {filtered ? "No chains match these filters" : RANGE_TITLE[range]}
      </EmptyState.Title>
      <EmptyState.Actions>
        {filtered ? (
          <Button
            onClick={() =>
              update({ q: undefined, state: undefined, person: undefined })
            }
            variant="outline"
          >
            Clear filters
          </Button>
        ) : null}
        {!filtered && range !== "month" ? (
          <Button onClick={() => update({ range: "month" })} variant="outline">
            Show this month
          </Button>
        ) : null}
      </EmptyState.Actions>
    </EmptyState>
  );
}
