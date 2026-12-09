import {
  type UseSuspenseQueryOptions,
  useSuspenseQuery,
} from "@tanstack/react-query";
import type { ComponentType } from "react";
import { AsideSection } from "@/ledger/components/aside-section/aside-section";
import type { Suggestion } from "@/ledger/queries/suggestion-queries";

export function SuggestedLinks<Key extends readonly unknown[]>({
  query,
  Row,
}: {
  readonly query: UseSuspenseQueryOptions<
    readonly Suggestion[],
    Error,
    readonly Suggestion[],
    Key
  >;
  readonly Row: ComponentType<{ readonly suggestion: Suggestion }>;
}) {
  const { data: suggestions } = useSuspenseQuery(query);
  if (suggestions.length === 0) {
    return null;
  }
  return (
    <AsideSection
      count={suggestions.length > 1 ? suggestions.length : undefined}
      label="Possibly related"
    >
      <ul className="flex flex-col">
        {suggestions.map((suggestion) => (
          <li key={suggestion.id}>
            <Row suggestion={suggestion} />
          </li>
        ))}
      </ul>
    </AsideSection>
  );
}
