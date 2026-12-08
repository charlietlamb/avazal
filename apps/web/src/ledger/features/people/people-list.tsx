import { useSuspenseQuery } from "@tanstack/react-query";
import { PeopleColumns } from "@/ledger/features/people/people-columns";
import { PeopleEmpty } from "@/ledger/features/people/people-empty";
import { PeopleGroup } from "@/ledger/features/people/people-group";
import { matchesPeopleSearch } from "@/ledger/features/people/people-search";
import {
  PossibleMatches,
  usePossibleMatches,
} from "@/ledger/features/people/possible-matches";
import { peopleOptions } from "@/ledger/queries/people-queries";

export function PeopleList({ q }: { readonly q: string | undefined }) {
  const { data } = useSuspenseQuery(peopleOptions());
  const matches = usePossibleMatches(q ? [] : data.items);
  const people = data.items.filter(matchesPeopleSearch(q));
  const team = people.filter((person) => person.team);
  const outside = people.filter((person) => !person.team);
  if (people.length === 0) {
    return <PeopleEmpty q={q} />;
  }
  return (
    <div className="flex min-h-0 grow basis-0 scroll-pt-9 flex-col overflow-y-auto px-(--panel-inset) pt-1">
      <PeopleColumns />
      {matches.length > 0 && <PossibleMatches matches={matches} />}
      {team.length > 0 && (
        <PeopleGroup first={matches.length === 0} people={team} title="Team" />
      )}
      {outside.length > 0 && (
        <PeopleGroup
          first={matches.length === 0 && team.length === 0}
          people={outside}
          title="Outside"
        />
      )}
    </div>
  );
}
