import { index, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { mailAccount } from "./accounts";
import { instant, organizationId } from "./columns";
import { mailThread } from "./threads";

export const mailMessage = pgTable(
  "mail_messages",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    accountId: text("account_id")
      .notNull()
      .references(() => mailAccount.id, { onDelete: "cascade" }),
    threadId: text("thread_id")
      .notNull()
      .references(() => mailThread.id, { onDelete: "cascade" }),
    providerMessageId: text("provider_message_id").notNull(),
    fromAddress: text("from_address").notNull(),
    toAddress: text("to_address").notNull(),
    subject: text("subject").notNull(),
    snippet: text("snippet").notNull(),
    internalDate: instant("internal_date").notNull(),
    syncedAt: instant("synced_at").notNull(),
  },
  (table) => [
    uniqueIndex("mail_messages_account_provider_idx").on(
      table.accountId,
      table.providerMessageId
    ),
    index("mail_messages_thread_idx").on(table.threadId),
  ]
);
