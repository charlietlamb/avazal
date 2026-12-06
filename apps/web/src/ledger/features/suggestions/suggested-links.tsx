import {
  type UseSuspenseQueryOptions,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { AsideSection } from "@/ledger/components/aside-section/aside-section";
import { SuggestionRow } from "@/ledger/features/suggestions/suggestion-row";
import type { Suggestion } from "@/ledger/queries/suggestion-queries";

export function SuggestedLinks<Key extends readonly unknown[]>({
  query,
}: {
  readonly query: UseSuspenseQueryOptions<
    readonly Suggestion[],
    Error,
    readonly Suggestion[],
    Key
  >;
}) {
  const { data: suggestions } = useSuspenseQuery(query);
  if (suggestions.length === 0) {
    return null;
  }
  return (
    <AsideSection count={suggestions.length} label="Suggested">
      <ul className="flex flex-col">
        {suggestions.map((suggestion) => (
          <li key={suggestion.chainId}>
            <SuggestionRow suggestion={suggestion} />
          </li>
        ))}
      </ul>
    </AsideSection>
  );
}
