import type { QueryClient } from "@tanstack/react-query";
import type { PersonRef } from "@/ledger/api/contract/person";
import { showsSampleData } from "@/ledger/api/ledger";
import { membersById } from "@/ledger/queries/compose-chain";
import { peopleOptions } from "@/ledger/queries/people-queries";
import { membersOptions } from "@/ledger/queries/settings-queries";

export const peopleById = async (
  client: QueryClient
): Promise<ReadonlyMap<string, PersonRef>> => {
  if (!showsSampleData) {
    return membersById(await client.ensureQueryData(membersOptions()));
  }
  const { items } = await client.ensureQueryData(peopleOptions());
  return new Map(
    items.flatMap(({ personId, ...person }) =>
      personId ? [[personId, { ...person, id: personId }]] : []
    )
  );
};
