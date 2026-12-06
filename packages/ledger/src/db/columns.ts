import { instant } from "@avazal/accounts/tables/columns";
import { type SQL, sql } from "drizzle-orm";
import {
  bigint,
  check,
  integer,
  type PgColumn,
  text,
} from "drizzle-orm/pg-core";

export const orgId = () => text("org_id").notNull();

export const seq = () => bigint("seq", { mode: "number" }).notNull();

export const nextSeq = () => seq().default(sql`nextval('ledger.seq')`);

export const untilSeq = () => bigint("until_seq", { mode: "number" });

export const cursorColumns = () => ({
  orgId: text("org_id").primaryKey(),
  seq: bigint("seq", { mode: "number" }).notNull().default(0),
  epoch: bigint("epoch", { mode: "number" }).notNull().default(0),
});

export const lease = () => ({
  state: text("state").notNull().default("pending"),
  leaseUntil: instant("lease_until"),
  leaseToken: text("lease_token"),
  attempts: integer("attempts").notNull().default(0),
});

export const isNull = (column: PgColumn): SQL => sql`${column} is null`;

export const forwardRange = (name: string, from: PgColumn, until: PgColumn) =>
  check(name, sql`${until} is null or ${until} > ${from}`);

export const supersedableRange = (
  name: string,
  from: PgColumn,
  until: PgColumn
) => check(name, sql`${until} is null or ${until} >= ${from}`);

export const isPending = (column: PgColumn): SQL => sql`${column} = 'pending'`;

export const unitInterval = (column: PgColumn): SQL =>
  sql`${column} between 0 and 1`;

export const decidedByHumans = (tier: PgColumn, decidedBy: PgColumn): SQL =>
  sql`(${tier} in ('confirmed', 'rejected')) = (${decidedBy} is not null)`;
