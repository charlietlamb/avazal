import { index, jsonb, pgTable, text } from "drizzle-orm/pg-core";
import { member } from "../auth/members";
import { instant, organizationId, sameTenant } from "../columns";

export const agentDevice = pgTable(
  "agent_devices",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    ownerUserId: text("owner_user_id").notNull(),
    name: text("name").notNull(),
    agents: jsonb("agents").$type<unknown>().notNull(),
    folders: jsonb("folders").$type<unknown>().notNull(),
    lastSeenAt: instant("last_seen_at").notNull(),
    createdAt: instant("created_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    index("agent_devices_org_idx").on(table.organizationId),
    sameTenant(
      "agent_devices_member_fk",
      [table.organizationId, table.ownerUserId],
      [member.organizationId, member.userId]
    ),
  ]
);
