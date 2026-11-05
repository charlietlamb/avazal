import { type SQL, sql } from "drizzle-orm";

export type LockHash = "hashtext" | "hashtextextended";

export const advisoryXactLockQuery = (key: string, hash: LockHash): SQL =>
  hash === "hashtext"
    ? sql`SELECT pg_advisory_xact_lock(hashtext(${key}))`
    : sql`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;

export const advisoryXactLock = <Result>(
  tx: { readonly execute: (query: SQL) => Result },
  key: string,
  hash: LockHash
) => tx.execute(advisoryXactLockQuery(key, hash));
