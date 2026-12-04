import { instant } from "@avazal/accounts/tables/columns";
import { member } from "@avazal/accounts/tables/members";
import { index, jsonb, pgTable, text } from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";

export const agentDevice = pgTable(
  "agent_devices",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    ownerUserId: text("owner_user_id").notNull(),
    name: text("name").notNull(),
    clis: jsonb("clis").$type<unknown>().notNull(),
    lastSeenAt: instant("last_seen_at").notNull(),
    createdAt: instant("created_at").notNull(),
  },
  (table) => [
    index("agent_devices_owner_idx").on(
      table.organizationId,
      table.ownerUserId
    ),
    sameTenant(
      "agent_devices_member_fk",
      [table.organizationId, table.ownerUserId],
      [member.organizationId, member.userId]
    ),
  ]
);
