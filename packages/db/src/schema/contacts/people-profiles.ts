import { instant } from "@avazal/accounts/tables/columns";
import { index, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { sealed, searchTerms } from "../crypto/columns";
import { mailAccount } from "../mail/accounts";

export const peopleProfile = pgTable(
  "people_profiles",
  {
    accountId: text("account_id").notNull(),
    resourceName: text("resource_name").notNull(),
    organizationId: organizationId(),
    userId: text("user_id").notNull(),
    emails: sealed("emails").notNull(),
    name: sealed("name"),
    photoUrl: sealed("photo_url"),
    company: sealed("company"),
    title: sealed("title"),
    searchTerms: searchTerms(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.accountId, table.resourceName] }),
    sameTenant(
      "people_profiles_account_fk",
      [table.accountId, table.organizationId],
      [mailAccount.id, mailAccount.organizationId]
    ),
    index("people_profiles_search_terms_idx").using("gin", table.searchTerms),
  ]
);
