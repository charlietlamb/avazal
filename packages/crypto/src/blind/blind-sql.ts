import type { SearchQuery } from "@avazal/contracts/search/query";
import { inArray, or, type SQL, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { ScopeKeys } from "../scopes/scope-keys";
import { lookupCandidates, queryHashes } from "./blind-index";

const int4Array = (values: readonly number[]) =>
  sql`ARRAY[${sql.join(
    values.map((value) => sql`${value}`),
    sql`, `
  )}]::int4[]`;

export const termsMatch = (
  keys: ScopeKeys,
  column: PgColumn,
  query: SearchQuery,
  tags: readonly string[] = []
): SQL | undefined =>
  or(
    ...keys.live.map(
      (material) =>
        sql`${column} @> ${int4Array(queryHashes(material, query, tags))}`
    )
  );

export const lookupMatch = (
  keys: ScopeKeys,
  column: PgColumn,
  value: string
): SQL => inArray(column, lookupCandidates(keys, value));
