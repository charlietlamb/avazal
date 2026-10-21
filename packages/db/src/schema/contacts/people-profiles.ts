import { index, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { mailAccount } from "../mail/accounts";
import { instant, organizationId, sameTenant } from "../mail/columns";

export const peopleProfile = pgTable(
  "people_profiles",
  {
    accountId: text("account_id").notNull(),
    resourceName: text("resource_name").notNull(),
    organizationId: organizationId(),
    userId: text("user_id").notNull(),
    emails: text("emails").array().notNull(),
    name: text("name"),
    photoUrl: text("photo_url"),
    company: text("company"),
    title: text("title"),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.accountId, table.resourceName] }),
    sameTenant(
      "people_profiles_account_fk",
      [table.accountId, table.organizationId],
      [mailAccount.id, mailAccount.organizationId]
    ),
    index("people_profiles_emails_idx").using("gin", table.emails),
  ]
);
