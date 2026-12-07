import { Schema } from "effect";
import type { Person } from "@/ledger/api/contract/person";
import { searchParams } from "@/ledger/lib/search-params";

export const validatePeopleSearch = searchParams({ q: Schema.String });

export const matchesPeopleSearch = (q: string | undefined) => {
  const needle = q?.trim().toLowerCase() ?? "";
  return (person: Person) =>
    [
      person.name,
      person.email ?? "",
      ...person.accounts.map((a) => a.handle),
    ].some((text) => text.toLowerCase().includes(needle));
};
