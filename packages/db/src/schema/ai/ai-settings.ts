import { boolean, pgTable, text } from "drizzle-orm/pg-core";
import { user } from "../auth/users";
import { sealed } from "../crypto/columns";
import { instant, organizationId } from "../mail/columns";

export const aiSettings = pgTable("ai_settings", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  organizationId: organizationId(),
  labelsSeededAt: instant("labels_seeded_at"),
  draftsEnabled: boolean("drafts_enabled").notNull().default(false),
  instructions: sealed("instructions"),
  createdAt: instant("created_at").notNull(),
  updatedAt: instant("updated_at").notNull(),
});
