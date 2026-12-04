import { instant } from "@avazal/accounts/tables/columns";
import { boolean, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { sealed } from "../crypto/columns";
import { chatWorkspace } from "./workspaces";

export const chatOrg = pgTable(
  "chat_orgs",
  {
    workspaceId: text("workspace_id").notNull(),
    externalId: text("external_id").notNull(),
    organizationId: organizationId(),
    name: sealed("name").notNull(),
    domain: sealed("domain"),
    iconUrl: sealed("icon_url"),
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
