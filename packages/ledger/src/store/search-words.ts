import { wordHashSets } from "@avazal/crypto/blind/word-match";
import { type SQL, sql } from "drizzle-orm";
import { Effect } from "effect";
import { searchKeys } from "./search-keys";

const hashArray = (hashes: readonly number[]) =>
  sql`ARRAY[${sql.join(
    hashes.map((hash) => sql`${hash}`),
    sql`, `
  )}]::int4[]`;

export const wordMatch = (orgId: string, query: string) =>
  Effect.map(searchKeys(orgId), (keys): SQL | undefined => {
    const sets = wordHashSets(keys, query);
    return sets.some((hashes) => hashes.length === 0)
      ? undefined
      : sql`(${sql.join(
          sets.map((hashes) => sql`e.search_terms @> ${hashArray(hashes)}`),
          sql` or `
        )})`;
  });
