import { pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { mailAccount } from "./accounts";
import { organizationId } from "./columns";

export const mailLabel = pgTable(
  "mail_labels",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    accountId: text("account_id")
      .notNull()
      .references(() => mailAccount.id, { onDelete: "cascade" }),
    providerLabelId: text("provider_label_id").notNull(),
    name: text("name").notNull(),
  },
  (table) => [
    uniqueIndex("mail_labels_account_provider_idx").on(
      table.accountId,
      table.providerLabelId
    ),
  ]
);
