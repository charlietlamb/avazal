import { type SQL, sql } from "drizzle-orm";
import { Schema } from "effect";
import { exhausted, reclaimable } from "../db/lease-sql";
import { OrganizationId } from "../schema/ids";
import type { LedgerDb } from "../store/ledger-db";
import { rowsOf } from "../store/store-call";
import { type SweepTable, sweepTables } from "./sweep-job";

const OrgRow = Schema.Struct({ org_id: OrganizationId });
const orgsOf = rowsOf(OrgRow);

const tableOf = (table: SweepTable) => sql`ledger.${sql.raw(table)}`;

const deadReason = (table: SweepTable) =>
  sweepTables[table].reasoned ? sql`reason = 'attempts', ` : sql``;

const eligible = (table: SweepTable) =>
  table === "fires" ? sql`not per_event and ` : sql``;

const clearReason = (table: SweepTable) =>
  sweepTables[table].reasoned ? sql`reason = null, ` : sql``;

const replayable = (table: SweepTable) => {
  const config: { readonly reasoned: boolean; readonly replayable?: string } =
    sweepTables[table];
  return sql`${config.reasoned ? sql`reason = 'attempts' and ` : sql``}${
    config.replayable === undefined
      ? sql``
      : sql`${sql.raw(config.replayable)} and `
  }`;
};

const inKeyOrder = (table: SweepTable, where: SQL) => {
  const key = sql.raw(sweepTables[table].key);
  return sql`(${key}) in (
    select ${key} from ${tableOf(table)} where ${where}
    order by ${key} for update)`;
};

export const deadLetter = async (
  db: LedgerDb,
  table: SweepTable,
  now: Date,
  maxAttempts: number
) => {
  const { rows } = await db.execute(sql`
    update ${tableOf(table)}
    set state = 'failed', ${deadReason(table)}lease_until = null, lease_token = null
    where ${inKeyOrder(table, sql`${eligible(table)}${exhausted(now, maxAttempts)}`)}
    returning org_id`);
  return orgsOf(rows);
};

export const stuckOrgs = async (
  db: LedgerDb,
  table: SweepTable,
  before: Date,
  limit: number,
  now: Date,
  maxAttempts: number
) => {
  const due = sql.raw(sweepTables[table].due);
  const { rows } = await db.execute(sql`
    select org_id from ${tableOf(table)}
    where ${eligible(table)}${reclaimable(now, maxAttempts)} and ${due} <= ${before}
    group by org_id order by min(${due}) limit ${limit}`);
  return orgsOf(rows).map((row) => row.org_id);
};

export const requeueDead = async (
  db: LedgerDb,
  table: SweepTable,
  orgId: string,
  maxAttempts: number
) => {
  const { rows } = await db.execute(sql`
    update ${tableOf(table)}
    set state = 'pending', ${clearReason(table)}attempts = 0, lease_until = null, lease_token = null
    where ${inKeyOrder(table, sql`${eligible(table)}org_id = ${orgId} and state = 'failed' and ${replayable(table)}attempts >= ${maxAttempts}`)}
    returning org_id`);
  return rows.length;
};
