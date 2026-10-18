import { bigint, jsonb, pgTable, text } from "drizzle-orm/pg-core";
import { mailAccount } from "./accounts";
import { instant, organizationId } from "./columns";

export const mailSyncState = pgTable("mail_sync_states", {
  accountId: text("account_id")
    .primaryKey()
    .references(() => mailAccount.id, { onDelete: "cascade" }),
  organizationId: organizationId(),
  cursor: jsonb("cursor"),
  backfillPageToken: text("backfill_page_token"),
  backfillCompletedAt: instant("backfill_completed_at"),
  watchExpiresAt: instant("watch_expires_at"),
  lastEventSeq: bigint("last_event_seq", { mode: "number" })
    .notNull()
    .default(0),
  lastSyncedAt: instant("last_synced_at"),
  updatedAt: instant("updated_at").notNull(),
});
