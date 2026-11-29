import { AccessAction, type ViewSource } from "@avazal/schema/access/events";
import type { AccessEventId, GrantId } from "@avazal/schema/access/ids";
import { index, jsonb, pgTable, text } from "drizzle-orm/pg-core";
import { organization } from "../auth/organizations";
import { user } from "../auth/users";
import { instant, oneOf, organizationId } from "../columns";

export const accessEvent = pgTable(
  "access_events",
  {
    id: text("id").$type<AccessEventId>().primaryKey(),
    organizationId: organizationId().references(() => organization.id, {
      onDelete: "cascade",
    }),
    actorUserId: text("actor_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    actorAgentId: text("actor_agent_id"),
    action: text("action").$type<AccessAction>().notNull(),
    objectId: text("object_id").notNull(),
    grantId: text("grant_id").$type<GrantId>(),
    metadata: jsonb("metadata").$type<ViewSource>(),
    at: instant("at").notNull(),
  },
  (table) => [
    index("access_events_object_idx").on(
      table.organizationId,
      table.objectId,
      table.at.desc()
    ),
    index("access_events_at_idx").on(table.at),
    oneOf("access_events_action_check", table.action, AccessAction.literals),
  ]
);
