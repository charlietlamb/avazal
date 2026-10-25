import { inArray, or, type SQL, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { lookupCandidates, queryHashes } from "./blind-index";
import type { KeyMaterial } from "./key-material";
import type { ScopeKeys } from "./scope-keys";
import type { SearchQuery } from "./search-query";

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

export const sealedWith = (column: PgColumn, material: KeyMaterial): SQL =>
  sql`substring(${column} from 2 for 16) = ${material.idBytes}`;
