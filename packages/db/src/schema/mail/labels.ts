import { pgTable, text, unique, uniqueIndex } from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { sealed } from "../crypto/columns";
import { mailAccount } from "./accounts";

export const mailLabel = pgTable(
  "mail_labels",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    accountId: text("account_id").notNull(),
    providerLabelId: text("provider_label_id").notNull(),
    name: sealed("name").notNull(),
  },
  (table) => [
    sameTenant(
      "mail_labels_account_fk",
      [table.accountId, table.organizationId],
      [mailAccount.id, mailAccount.organizationId]
    ),
    uniqueIndex("mail_labels_account_provider_idx").on(
      table.accountId,
      table.providerLabelId
    ),
    unique("mail_labels_id_org_key").on(table.id, table.organizationId),
  ]
);
