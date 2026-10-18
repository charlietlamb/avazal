import { index, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { mailAccount } from "./accounts";
import { instant, organizationId } from "./columns";

export const mailThread = pgTable(
  "mail_threads",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    accountId: text("account_id")
      .notNull()
      .references(() => mailAccount.id, { onDelete: "cascade" }),
    providerThreadId: text("provider_thread_id").notNull(),
    subject: text("subject").notNull(),
    snippet: text("snippet").notNull(),
    lastMessageAt: instant("last_message_at").notNull(),
  },
  (table) => [
    uniqueIndex("mail_threads_account_provider_idx").on(
      table.accountId,
      table.providerThreadId
    ),
    index("mail_threads_account_last_message_idx").on(
      table.accountId,
      table.lastMessageAt.desc()
    ),
  ]
);
