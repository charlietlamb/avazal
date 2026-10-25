import { jsonb, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { lookup, sealed } from "../crypto/columns";
import { mailAccount } from "../mail/accounts";
import { instant, organizationId, sameTenant } from "../mail/columns";

export const senderOverride = pgTable(
  "sender_overrides",
  {
    organizationId: organizationId(),
    accountId: text("account_id").notNull(),
    senderEmail: sealed("sender_email").notNull(),
    senderLookup: lookup("sender_lookup").notNull(),
    action: jsonb("action").notNull(),
    createdAt: instant("created_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.accountId, table.senderLookup] }),
    sameTenant(
      "sender_overrides_account_fk",
      [table.accountId, table.organizationId],
      [mailAccount.id, mailAccount.organizationId]
    ),
  ]
);
