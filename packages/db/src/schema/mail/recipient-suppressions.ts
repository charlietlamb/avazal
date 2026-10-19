import { pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { mailAccount } from "./accounts";
import { instant, organizationId, sameTenant } from "./columns";

export const mailRecipientSuppression = pgTable(
  "mail_recipient_suppressions",
  {
    accountId: text("account_id").notNull(),
    address: text("address").notNull(),
    organizationId: organizationId(),
    reason: text("reason").notNull(),
    sourceReportMessageId: text("source_report_message_id"),
    expiresAt: instant("expires_at"),
    createdAt: instant("created_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.accountId, table.address] }),
    sameTenant(
      "mail_recipient_suppressions_account_fk",
      [table.accountId, table.organizationId],
      [mailAccount.id, mailAccount.organizationId]
    ),
  ]
);
