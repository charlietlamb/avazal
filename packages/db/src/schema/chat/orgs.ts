import { boolean, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { instant, organizationId, sameTenant } from "../mail/columns";
import { chatWorkspace } from "./workspaces";

export const chatOrg = pgTable(
  "chat_orgs",
  {
    workspaceId: text("workspace_id").notNull(),
    externalId: text("external_id").notNull(),
    organizationId: organizationId(),
    name: text("name").notNull(),
    domain: text("domain"),
    iconUrl: text("icon_url"),
    isHome: boolean("is_home").notNull().default(false),
    syncedAt: instant("synced_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.externalId] }),
    sameTenant(
      "chat_orgs_workspace_fk",
      [table.workspaceId, table.organizationId],
      [chatWorkspace.id, chatWorkspace.organizationId]
    ),
  ]
);
