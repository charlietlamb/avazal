import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { member } from "@avazal/accounts/tables/members";
import { bytea } from "@avazal/db-client/columns";
import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  jsonb,
  pgTable,
  text,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { sealed } from "../crypto/columns";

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
    scope: text("scope").notNull().default("personal"),
    fronts: jsonb("fronts")
      .$type<unknown>()
      .notNull()
      .default(sql`'{"_tag":"Keys"}'::jsonb`),
    posting: jsonb("posting")
      .$type<unknown>()
      .notNull()
      .default(sql`'{"_tag":"SharedBot"}'::jsonb`),
    postAsOwnerFallback: boolean("post_as_owner_fallback")
      .notNull()
      .default(false),
    transfer: jsonb("transfer").$type<unknown>(),
    enabled: boolean("enabled").notNull().default(true),
    createdAt: instant("created_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("agent_identities_handle_key").on(
      table.organizationId,
      table.handle
    ),
    unique("agent_identities_id_org_key").on(table.id, table.organizationId),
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
    oneOf("agent_identities_scope_check", table.scope, ["personal", "org"]),
    uniqueIndex("agent_identities_connection_key")
      .on(table.organizationId, sql`(${table.fronts} ->> 'connectionId')`)
      .where(sql`${table.fronts} ->> '_tag' = 'Connection'`),
    sameTenant(
      "agent_identities_member_fk",
      [table.organizationId, table.ownerUserId],
      [member.organizationId, member.userId]
    ),
  ]
);
