import { describe, expect, test } from "bun:test";
import { sql } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core/dialect";
import { advisoryXactLockQuery } from "../src/advisory-lock";

const dialect = new PgDialect();
const query = (fragment: ReturnType<typeof sql>) => {
  const { sql: text, params } = dialect.sqlToQuery(fragment);
  return { text: text.toLowerCase(), params };
};

describe("advisoryXactLockQuery", () => {
  test("hashtext keys lock the same id as the per-package queries did", () => {
    const key = "sidebar:chac_1";
    expect(query(advisoryXactLockQuery(key, "hashtext"))).toEqual(
      query(sql`SELECT pg_advisory_xact_lock(hashtext(${key}))`)
    );
  });

  test("hashtextextended keys lock the same id as the documents query did", () => {
    const key = "documents:org_1";
    expect(query(advisoryXactLockQuery(key, "hashtextextended"))).toEqual(
      query(sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`)
    );
  });
});
