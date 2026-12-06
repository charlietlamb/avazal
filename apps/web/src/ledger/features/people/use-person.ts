import { useSuspenseQuery } from "@tanstack/react-query";
import { notFound } from "@tanstack/react-router";
import { peopleOptions, personOf } from "@/ledger/queries/people-queries";

export function usePerson(personId: string) {
  const { data } = useSuspenseQuery(peopleOptions());
  const person = personOf(data, personId);
  if (person === undefined) {
    throw notFound();
  }
  return person;
}
