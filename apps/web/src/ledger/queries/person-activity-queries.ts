import type { Person } from "@/ledger/api/contract/person";
import { logEventsOptions } from "@/ledger/queries/log-queries";

export const personActivityOptions = (person: Person) =>
  logEventsOptions(
    person.personId ? { person: [person.personId] } : { actor: person.id }
  );
