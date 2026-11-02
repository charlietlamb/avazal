import { pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { user } from "../auth/users";
import { instant, organizationId } from "../columns";
import { sealed } from "../crypto/columns";

export const chatTaskView = pgTable(
  "chat_task_views",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    organizationId: organizationId(),
    sourceKey: text("source_key").notNull(),
    view: sealed("view").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.userId, table.organizationId, table.sourceKey],
    }),
  ]
);
