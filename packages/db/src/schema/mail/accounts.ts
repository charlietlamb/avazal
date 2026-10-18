import { index, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { user } from "../auth/users";
import { instant, organizationId } from "./columns";

export const mailAccount = pgTable(
  "mail_accounts",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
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
    index("mail_accounts_status_idx").on(table.status),
  ]
);
