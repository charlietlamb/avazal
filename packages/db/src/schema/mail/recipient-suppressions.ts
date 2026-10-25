import { pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { instant, organizationId, sameTenant } from "../columns";
import { lookup, sealed } from "../crypto/columns";
import { mailAccount } from "./accounts";

export const mailRecipientSuppression = pgTable(
  "mail_recipient_suppressions",
  {
    accountId: text("account_id").notNull(),
    address: sealed("address").notNull(),
    addressLookup: lookup("address_lookup").notNull(),
    organizationId: organizationId(),
    reason: sealed("reason").notNull(),
    sourceReportMessageId: text("source_report_message_id"),
    expiresAt: instant("expires_at"),
    createdAt: instant("created_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.accountId, table.addressLookup] }),
    sameTenant(
      "mail_recipient_suppressions_account_fk",
      [table.accountId, table.organizationId],
      [mailAccount.id, mailAccount.organizationId]
    ),
  ]
);
