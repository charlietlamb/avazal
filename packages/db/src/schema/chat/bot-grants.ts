import { account } from "@avazal/accounts/tables/accounts";
import { instant } from "@avazal/accounts/tables/columns";
import { pgTable, text, unique } from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { chatAccount } from "./accounts";
import { chatWorkspace } from "./workspaces";

export const chatBotGrant = pgTable(
  "chat_bot_grants",
  {
    workspaceId: text("workspace_id").primaryKey(),
    organizationId: organizationId(),
    installerAccountId: text("installer_account_id").notNull(),
    authAccountId: text("auth_account_id")
      .notNull()
      .references(() => account.id, { onDelete: "cascade" }),
    botUserId: text("bot_user_id"),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    unique("chat_bot_grants_auth_account_key").on(table.authAccountId),
    sameTenant(
      "chat_bot_grants_workspace_fk",
      [table.workspaceId, table.organizationId],
      [chatWorkspace.id, chatWorkspace.organizationId]
    ),
    sameTenant(
      "chat_bot_grants_installer_fk",
      [table.installerAccountId, table.organizationId],
      [chatAccount.id, chatAccount.organizationId]
    ),
  ]
);
