import { type SQL, sql } from "drizzle-orm";

const NUMERIC = "^[0-9]+(\\.[0-9]+)*$";

const parts = (version: SQL) =>
  sql`case when ${version} ~ ${NUMERIC} then string_to_array(${version}, '.')::int[] end`;

export const versionBefore = (older: SQL, newer: SQL) =>
  sql`coalesce(${parts(older)} < ${parts(newer)}, false)`;
