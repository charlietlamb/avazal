import { instant } from "@avazal/accounts/tables/columns";
import { sql } from "drizzle-orm";
import { index, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { mailMessage } from "./messages";

export const mailPendingChange = pgTable(
  "mail_pending_changes",
  {
    messageId: text("message_id").notNull(),
    field: text("field").notNull(),
    action: text("action").notNull(),
    organizationId: organizationId(),
    accountId: text("account_id").notNull(),
    requestedAt: instant("requested_at").notNull(),
    pushedAt: instant("pushed_at"),
  },
  (table) => [
    primaryKey({ columns: [table.messageId, table.field] }),
    sameTenant(
      "mail_pending_changes_message_fk",
      [table.messageId, table.organizationId],
      [mailMessage.id, mailMessage.organizationId]
    ),
    index("mail_pending_changes_unpushed_idx")
      .on(table.accountId, table.requestedAt)
      .where(sql`${table.pushedAt} IS NULL`),
  ]
);
