import { boolean, pgTable, text } from "drizzle-orm/pg-core";
import { user } from "../auth/users";
import { instant } from "../mail/columns";

export const aiSettings = pgTable("ai_settings", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  labelsSeededAt: instant("labels_seeded_at"),
  draftsEnabled: boolean("drafts_enabled").notNull().default(false),
  instructions: text("instructions").notNull().default(""),
  createdAt: instant("created_at").notNull(),
  updatedAt: instant("updated_at").notNull(),
});
