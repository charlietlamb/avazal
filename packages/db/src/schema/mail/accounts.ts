import { index, pgTable, text, unique, uniqueIndex } from "drizzle-orm/pg-core";
import { organization } from "../auth/organizations";
import { user } from "../auth/users";
import { instant } from "./columns";

export const mailAccount = pgTable(
  "mail_accounts",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    email: text("email").notNull(),
    status: text("status").notNull(),
    statusReason: text("status_reason"),
    createdAt: instant("created_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("mail_accounts_org_provider_email_idx").on(
      table.organizationId,
      table.provider,
      table.email
    ),
    unique("mail_accounts_id_org_key").on(table.id, table.organizationId),
    index("mail_accounts_status_idx").on(table.status),
    index("mail_accounts_user_idx").on(table.userId),
  ]
);
