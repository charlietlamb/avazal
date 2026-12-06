import {
  type UseSuspenseQueryOptions,
  useSuspenseQuery,
} from "@tanstack/react-query";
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
    <section className="flex flex-col gap-1.5">
      <div className="flex h-7 items-center gap-1.5">
        <div className="font-medium text-ink-muted text-label/4.5">
          Suggested
        </div>
        <div className="grow basis-0" />
        <div className="shrink-0 text-ink-faint text-xs/4">
          {suggestions.length}
        </div>
      </div>
      <ul className="flex flex-col">
        {suggestions.map((suggestion) => (
          <li key={suggestion.chainId}>
            <SuggestionRow suggestion={suggestion} />
          </li>
        ))}
      </ul>
    </section>
  );
}
