import type { QueryClient } from "@tanstack/react-query";
import type { People } from "@/ledger/queries/compose-inbox";
import { peopleRefs } from "@/ledger/queries/compose-people";
import { peopleOptions } from "@/ledger/queries/people-queries";

export const peopleById = async (client: QueryClient): Promise<People> =>
  peopleRefs(await client.ensureQueryData(peopleOptions()));
