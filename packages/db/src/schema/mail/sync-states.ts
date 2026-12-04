import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { and, eq, type SQLWrapper } from "drizzle-orm";
import { jsonb, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { mailAccount } from "./accounts";

export const GMAIL_RESOURCE = "gmail";

const GOOGLE_SYNC_RESOURCES = [
  GMAIL_RESOURCE,
  "people:otherContacts",
  "people:connections",
] as const;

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
    oneOf(
      "google_sync_states_resource_check",
      table.resource,
      GOOGLE_SYNC_RESOURCES
    ),
  ]
);

export const gmailSyncRow = (accountId: SQLWrapper | string) =>
  and(
    eq(googleSyncState.accountId, accountId),
    eq(googleSyncState.resource, GMAIL_RESOURCE)
  );
