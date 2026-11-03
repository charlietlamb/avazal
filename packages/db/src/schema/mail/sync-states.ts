import { and, eq, type SQLWrapper } from "drizzle-orm";
import { jsonb, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { instant, organizationId, sameTenant } from "../columns";
import { mailAccount } from "./accounts";

export const GMAIL_RESOURCE = "gmail";

export const googleSyncState = pgTable(
  "google_sync_states",
  {
    accountId: text("account_id").notNull(),
    resource: text("resource").notNull().default(GMAIL_RESOURCE),
    organizationId: organizationId(),
    cursor: jsonb("cursor"),
    backfillPageToken: text("backfill_page_token"),
    backfillCompletedAt: instant("backfill_completed_at"),
    backfillProgressAt: instant("backfill_progress_at"),
    watchExpiresAt: instant("watch_expires_at"),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.accountId, table.resource] }),
    sameTenant(
      "google_sync_states_account_fk",
      [table.accountId, table.organizationId],
      [mailAccount.id, mailAccount.organizationId]
    ),
  ]
);

export const gmailSyncRow = (accountId: SQLWrapper | string) =>
  and(
    eq(googleSyncState.accountId, accountId),
    eq(googleSyncState.resource, GMAIL_RESOURCE)
  );
