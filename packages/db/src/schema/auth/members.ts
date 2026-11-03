import { index, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { instant } from "../columns";
import { organization } from "./organizations";
import { user } from "./users";

export const member = pgTable(
  "member",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    createdAt: instant("created_at").notNull(),
  },
  (table) => [
    index("member_user_id_idx").on(table.userId),
    uniqueIndex("member_organization_user_idx").on(
      table.organizationId,
      table.userId
    ),
  ]
);
