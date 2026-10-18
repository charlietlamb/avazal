import { bigint, integer, jsonb, pgTable, text } from "drizzle-orm/pg-core";
import { mailAccount } from "./accounts";
import { instant, organizationId, sameTenant } from "./columns";

export const mailSyncState = pgTable(
  "mail_sync_states",
  {
    accountId: text("account_id").primaryKey(),
    organizationId: organizationId(),
    cursor: jsonb("cursor"),
    backfillPageToken: text("backfill_page_token"),
    backfillCompletedAt: instant("backfill_completed_at"),
    backfillProgressAt: instant("backfill_progress_at"),
    watchExpiresAt: instant("watch_expires_at"),
    lastEventSeq: bigint("last_event_seq", { mode: "number" })
      .notNull()
      .default(0),
    lastSyncedAt: instant("last_synced_at"),
    tokenFailures: integer("token_failures").notNull().default(0),
    tokenFailingSince: instant("token_failing_since"),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    sameTenant(
      "mail_sync_states_account_fk",
      [table.accountId, table.organizationId],
      [mailAccount.id, mailAccount.organizationId]
    ),
  ]
);
