import { index, pgTable, text } from "drizzle-orm/pg-core";
import { organization } from "../auth/organizations";
import { user } from "../auth/users";
import { sealed } from "../crypto/columns";
import { instant } from "../mail/columns";

export const smartLabel = pgTable(
  "smart_labels",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: sealed("name").notNull(),
    description: sealed("description").notNull(),
    color: text("color").notNull(),
    createdAt: instant("created_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [index("smart_labels_user_idx").on(table.userId)]
);
