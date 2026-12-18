import { instant } from "@avazal/accounts/tables/columns";
import { user } from "@avazal/accounts/tables/users";
import { pgTable, primaryKey, text } from "drizzle-orm/pg-core";

export const resourceAccessRequest = pgTable(
  "resource_access_requests",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    sourceObjectId: text("source_object_id").notNull(),
    createdAt: instant("created_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.sourceObjectId] })]
);
