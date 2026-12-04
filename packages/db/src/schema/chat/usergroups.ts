import { instant } from "@avazal/accounts/tables/columns";
import { sql } from "drizzle-orm";
import { boolean, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { sealed } from "../crypto/columns";
import { chatWorkspace } from "./workspaces";

export const chatUsergroup = pgTable(
  "chat_usergroups",
  {
    workspaceId: text("workspace_id").notNull(),
    externalId: text("external_id").notNull(),
    organizationId: organizationId(),
    handle: sealed("handle").notNull(),
    name: sealed("name").notNull(),
    description: sealed("description"),
    memberExternalIds: text("member_external_ids")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    disabled: boolean("disabled").notNull().default(false),
    syncedAt: instant("synced_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.externalId] }),
    sameTenant(
      "chat_usergroups_workspace_fk",
      [table.workspaceId, table.organizationId],
      [chatWorkspace.id, chatWorkspace.organizationId]
    ),
  ]
);
