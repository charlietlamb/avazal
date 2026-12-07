import type { Person } from "@/ledger/api/contract/person";
import type { ServerOutput } from "@/ledger/api/contract/server-operations";

export type Suggestion = ServerOutput<"people.suggestions">["items"][number];

export interface SuggestedMatch {
  readonly account: Person;
  readonly person: Person;
  readonly suggestion: Suggestion;
}

export const suggestedMatches = (
  people: readonly Person[],
  suggestions: readonly Suggestion[]
): SuggestedMatch[] =>
  suggestions.flatMap((suggestion) => {
    const account = people.find((person) =>
      person.accounts.some((candidate) => candidate.key === suggestion.actor)
    );
    const person = people.find(
      (candidate) => candidate.personId === suggestion.personId
    );
    return account && person && account.id !== person.id
      ? [{ suggestion, account, person }]
      : [];
  });

export const suggestedFirst = (
  person: Person,
  others: readonly Person[],
  matches: readonly SuggestedMatch[]
) => {
  const partners = new Set(
    matches.flatMap(({ account, person: into }) => {
      if (account.id === person.id) {
        return [into.id];
      }
      return into.id === person.id ? [account.id] : [];
    })
  );
  return others.toSorted(
    (a, b) => Number(partners.has(b.id)) - Number(partners.has(a.id))
  );
};
