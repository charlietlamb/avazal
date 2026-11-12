import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { instant, oneOf, organizationId, sameTenant } from "../columns";
import { bytea, sealed } from "../crypto/columns";
import { member } from "./members";

export const agentIdentity = pgTable(
  "agent_identities",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    ownerUserId: text("owner_user_id").notNull(),
    name: text("name").notNull(),
    handle: text("handle").notNull(),
    picture: text("picture").notNull(),
    photo: bytea("photo"),
    instructions: sealed("instructions"),
    permissions: jsonb("permissions").$type<readonly string[]>().notNull(),
    reach: jsonb("reach").$type<unknown>().notNull(),
    audience: text("audience").notNull(),
    enabled: boolean("enabled").notNull().default(true),
    createdAt: instant("created_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("agent_identities_handle_key").on(
      table.organizationId,
      table.handle
    ),
    uniqueIndex("agent_identities_picture_key").on(table.picture),
    uniqueIndex("agent_identities_name_key").on(
      table.organizationId,
      sql`lower(${table.name})`
    ),
    index("agent_identities_owner_idx").on(
      table.organizationId,
      table.ownerUserId
    ),
    oneOf("agent_identities_audience_check", table.audience, ["owner", "org"]),
    sameTenant(
      "agent_identities_member_fk",
      [table.organizationId, table.ownerUserId],
      [member.organizationId, member.userId]
    ),
  ]
);
