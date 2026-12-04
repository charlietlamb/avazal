import { instant } from "@avazal/accounts/tables/columns";
import { member } from "@avazal/accounts/tables/members";
import { boolean, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { sameTenant } from "../columns";
import { sealed } from "../crypto/columns";

export const memberSettings = pgTable(
  "member_settings",
  {
    organizationId: text("organization_id").notNull(),
    userId: text("user_id").notNull(),
    aiDraftsEnabled: boolean("ai_drafts_enabled").notNull().default(false),
    aiInstructions: sealed("ai_instructions"),
    chatPreferences: sealed("chat_preferences"),
    createdAt: instant("created_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.organizationId, table.userId] }),
    sameTenant(
      "member_settings_member_fk",
      [table.organizationId, table.userId],
      [member.organizationId, member.userId]
    ),
  ]
);
