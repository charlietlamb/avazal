import { sql } from "drizzle-orm";
import { Schema } from "effect";
import { OrganizationId } from "../../../schema/ids";
import type { LedgerDb } from "../../../store/ledger-db";
import { select, storeCall } from "../../../store/store-call";

export const insertState = (
  db: LedgerDb,
  orgId: string,
  adminId: string,
  stateHash: string,
  at: Date,
  expiresAt: Date
) =>
  storeCall(() =>
    db.execute(
      sql`insert into ledger.slack_oauth_states (org_id, state_hash, admin_id, created_at, expires_at) values (${orgId}, ${stateHash}, ${adminId}, ${at}, ${expiresAt})`
    )
  );

const Claimed = Schema.Struct({
  org_id: OrganizationId,
  admin_id: Schema.String,
});

export const consumeState = (db: LedgerDb, stateHash: string, now: Date) =>
  select(
    db,
    Claimed,
    sql`delete from ledger.slack_oauth_states where state_hash = ${stateHash} and expires_at > ${now} returning org_id, admin_id`
  );
