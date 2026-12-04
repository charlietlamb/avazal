import { sql } from "drizzle-orm";
import { Schema } from "effect";
import { expiredLease, reclaimable } from "../db/lease-sql";
import { OrganizationId } from "../schema/ids";
import type { LedgerDb } from "../store/ledger-db";
import { rowsOf } from "../store/store-call";
import { type SweepTable, sweepTables } from "./sweep-job";

const OrgRow = Schema.Struct({ org_id: OrganizationId });
const orgsOf = rowsOf(OrgRow);

const tableOf = (table: SweepTable) => sql`ledger.${sql.raw(table)}`;

export const deadLetter = async (
  db: LedgerDb,
  table: SweepTable,
  now: Date,
  maxAttempts: number
) => {
  const { rows } = await db.execute(sql`
    update ${tableOf(table)}
    set state = 'failed', lease_until = null, lease_token = null
    where ${expiredLease(now)} and attempts >= ${maxAttempts}
    returning org_id`);
  return orgsOf(rows);
};

export const stuckOrgs = async (
  db: LedgerDb,
  table: SweepTable,
  window: { readonly from: Date; readonly to: Date },
  limit: number,
  now: Date,
  maxAttempts: number
) => {
  const due = sql.raw(sweepTables[table].due);
  const { rows } = await db.execute(sql`
    select org_id from ${tableOf(table)}
    where ${reclaimable(now, maxAttempts)} and ${due} between ${window.from} and ${window.to}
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
    set state = 'pending', attempts = 0, lease_until = null, lease_token = null
    where org_id = ${orgId} and state = 'failed' and attempts >= ${maxAttempts}
    returning org_id`);
  return rows.length;
};
