import { useSuspenseQuery } from "@tanstack/react-query";
import { PeopleGroup } from "@/ledger/features/people/people-group";
import { peopleOptions } from "@/ledger/queries/people-queries";

export function PeopleList({ q }: { readonly q: string | undefined }) {
  const { data } = useSuspenseQuery(peopleOptions(q));
  const team = data.items.filter((person) => person.team);
  const outside = data.items.filter((person) => !person.team);
  return (
    <div className="flex min-h-0 grow basis-0 flex-col overflow-y-auto px-6 pt-1">
      {team.length > 0 && <PeopleGroup first people={team} title="Team" />}
      {outside.length > 0 && (
        <PeopleGroup
          first={team.length === 0}
          people={outside}
          title="Outside"
        />
      )}
    </div>
  );
}
