import type { ChatPreferences } from "@avazal/schema/chat-saved";
import { jsonb, pgTable, text } from "drizzle-orm/pg-core";
import { user } from "../auth/users";
import { instant, organizationId } from "../mail/columns";

export const chatPreferences = pgTable("chat_preferences", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  organizationId: organizationId(),
  preferences: jsonb("preferences")
    .$type<typeof ChatPreferences.Encoded>()
    .notNull(),
  updatedAt: instant("updated_at").notNull(),
});
