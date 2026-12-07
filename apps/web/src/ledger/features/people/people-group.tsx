import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import type { Person } from "@/ledger/api/contract/person";
import { PersonRow } from "@/ledger/features/people/person-row";

export function GroupTitle({
  first,
  children,
}: {
  readonly first: boolean;
  readonly children: ReactNode;
}) {
  return (
    <h2
      className={cn(
        "flex shrink-0 items-center px-2 font-medium text-ink-muted text-xs/4",
        first ? "h-9" : "h-12 pt-3"
      )}
    >
      {children}
    </h2>
  );
}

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
      <GroupTitle first={first}>{title}</GroupTitle>
      {people.map((person) => (
        <PersonRow key={person.id} person={person} />
      ))}
    </section>
  );
}
