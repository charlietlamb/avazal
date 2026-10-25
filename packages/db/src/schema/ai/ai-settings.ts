import { boolean, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { user } from "../auth/users";
import { instant, organizationId } from "../columns";
import { sealed } from "../crypto/columns";

export const aiSettings = pgTable(
  "ai_settings",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    organizationId: organizationId(),
    labelsSeededAt: instant("labels_seeded_at"),
    draftsEnabled: boolean("drafts_enabled").notNull().default(false),
    instructions: sealed("instructions"),
    createdAt: instant("created_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.organizationId] })]
);
