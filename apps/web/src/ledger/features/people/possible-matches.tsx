import { useSuspenseQuery } from "@tanstack/react-query";
import type { Person } from "@/ledger/api/contract/person";
import { MatchRow } from "@/ledger/features/people/match-row";
import { GroupTitle } from "@/ledger/features/people/people-group";
import {
  type SuggestedMatch,
  suggestedMatches,
} from "@/ledger/features/people/suggested-matches";
import { suggestionsOptions } from "@/ledger/queries/people-queries";
import { sessionOptions } from "@/ledger/queries/settings-queries";

export function usePossibleMatches(
  people: readonly Person[]
): SuggestedMatch[] {
  const { data: suggestions } = useSuspenseQuery(suggestionsOptions());
  const { data: viewer } = useSuspenseQuery(sessionOptions());
  return viewer.role === "member"
    ? []
    : suggestedMatches(people, suggestions.items);
}

export function PossibleMatches({
  matches,
}: {
  readonly matches: readonly SuggestedMatch[];
}) {
  return (
    <section className="flex flex-col">
      <GroupTitle first>Possible matches</GroupTitle>
      {matches.map((match) => (
        <MatchRow
          key={`${match.suggestion.actor} ${match.suggestion.personId}`}
          {...match}
        />
      ))}
    </section>
  );
}
