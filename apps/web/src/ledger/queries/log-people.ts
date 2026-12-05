import type { QueryClient } from "@tanstack/react-query";
import type { PersonRef } from "@/ledger/api/contract/person";
import { showsSampleData } from "@/ledger/api/ledger";
import { peopleOptions } from "@/ledger/queries/people-queries";

export const peopleById = async (
  client: QueryClient
): Promise<ReadonlyMap<string, PersonRef>> => {
  if (!showsSampleData) {
    return new Map();
  }
  const { items } = await client.ensureQueryData(peopleOptions());
  return new Map(items.map((person) => [person.id, person]));
};
