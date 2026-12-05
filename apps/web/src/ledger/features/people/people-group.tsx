import { cn } from "@avazal/ui/lib/utils";
import type { Person } from "@/ledger/api/contract/person";
import { PersonRow } from "@/ledger/features/people/person-row";

export function PeopleGroup({
  title,
  people,
  first,
}: {
  readonly title: string;
  readonly people: readonly Person[];
  readonly first: boolean;
}) {
  return (
    <section className="flex flex-col">
      <h2
        className={cn(
          "flex shrink-0 items-center px-2 font-medium text-ink-muted text-xs/4",
          first ? "h-9" : "h-12 pt-3"
        )}
      >
        {title}
      </h2>
      {people.map((person) => (
        <PersonRow key={person.id} person={person} />
      ))}
    </section>
  );
}
