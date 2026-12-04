import { instant } from "@avazal/accounts/tables/columns";
import { member } from "@avazal/accounts/tables/members";
import { pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { sealed } from "../crypto/columns";

export const chatTaskView = pgTable(
  "chat_task_views",
  {
    userId: text("user_id").notNull(),
    organizationId: organizationId(),
    sourceKey: text("source_key").notNull(),
    view: sealed("view").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.userId, table.organizationId, table.sourceKey],
    }),
    sameTenant(
      "chat_task_views_member_fk",
      [table.organizationId, table.userId],
      [member.organizationId, member.userId]
    ),
  ]
);
