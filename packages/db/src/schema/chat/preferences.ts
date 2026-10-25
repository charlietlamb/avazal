import { pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { user } from "../auth/users";
import { instant, organizationId } from "../columns";
import { sealed } from "../crypto/columns";

export const chatPreferences = pgTable(
  "chat_preferences",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    organizationId: organizationId(),
    preferences: sealed("preferences").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.organizationId] })]
);
