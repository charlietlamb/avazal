import { useSuspenseQuery } from "@tanstack/react-query";
import type { Person } from "@/ledger/api/contract/person";
import { MatchRow } from "@/ledger/features/people/match-row";
import { GroupTitle } from "@/ledger/features/people/people-group";
import { suggestionsOptions } from "@/ledger/queries/people-queries";
import { sessionOptions } from "@/ledger/queries/settings-queries";

type Match = Parameters<typeof MatchRow>[0];

export function usePossibleMatches(people: readonly Person[]): Match[] {
  const { data: suggestions } = useSuspenseQuery(suggestionsOptions());
  const { data: viewer } = useSuspenseQuery(sessionOptions());
  if (viewer.role === "member") {
    return [];
  }
  return suggestions.items.flatMap((suggestion) => {
    const account = people.find((person) =>
      person.accounts.some((candidate) => candidate.key === suggestion.actor)
    );
    const person = people.find(
      (candidate) => candidate.personId === suggestion.personId
    );
    return account && person && account !== person
      ? [{ suggestion, account, person }]
      : [];
  });
}

export function PossibleMatches({
  matches,
}: {
  readonly matches: readonly Match[];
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
