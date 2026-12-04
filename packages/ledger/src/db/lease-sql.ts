import { type SQL, sql } from "drizzle-orm";

export const expiredLease = (now: Date): SQL =>
  sql`state = 'leased' and lease_until < ${now}`;

export const reclaimable = (now: Date, maxAttempts: number): SQL =>
  sql`(state = 'pending' or (${expiredLease(now)})) and attempts < ${maxAttempts}`;
