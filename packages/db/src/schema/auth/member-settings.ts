import { boolean, jsonb, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { instant, sameTenant } from "../columns";
import { sealed } from "../crypto/columns";
import { member } from "./members";

export const memberSettings = pgTable(
  "member_settings",
  {
    organizationId: text("organization_id").notNull(),
    userId: text("user_id").notNull(),
    aiDraftsEnabled: boolean("ai_drafts_enabled").notNull().default(false),
    localRunAccess: text("local_run_access").notNull().default("everyone"),
    localRunMembers: jsonb("local_run_members")
      .$type<readonly string[]>()
      .notNull()
      .default([]),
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
