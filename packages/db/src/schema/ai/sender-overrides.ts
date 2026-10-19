import { jsonb, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { mailAccount } from "../mail/accounts";
import { instant, organizationId, sameTenant } from "../mail/columns";

export const senderOverride = pgTable(
  "sender_overrides",
  {
    organizationId: organizationId(),
    accountId: text("account_id").notNull(),
    senderEmail: text("sender_email").notNull(),
    action: jsonb("action").notNull(),
    createdAt: instant("created_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.accountId, table.senderEmail] }),
    sameTenant(
      "sender_overrides_account_fk",
      [table.accountId, table.organizationId],
      [mailAccount.id, mailAccount.organizationId]
    ),
  ]
);
