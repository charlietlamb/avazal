import { type SQL, sql } from "drizzle-orm";

export interface TimeWindow {
  readonly from?: Date;
  readonly to?: Date;
}

export const inWindow = (column: SQL, { from, to }: TimeWindow): SQL =>
  sql`${from === undefined ? sql`true` : sql`${column} >= ${from.toISOString()}::timestamptz`}
    and ${to === undefined ? sql`true` : sql`${column} < ${to.toISOString()}::timestamptz`}`;
