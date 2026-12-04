import { account } from "@avazal/accounts/tables/accounts";
import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { user } from "@avazal/accounts/tables/users";
import { ChatAccountStatus } from "@avazal/schema/chat/chat";
import { index, pgTable, text, unique, uniqueIndex } from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { chatWorkspace } from "./workspaces";

export const chatAccount = pgTable(
  "chat_accounts",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    workspaceId: text("workspace_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    authAccountId: text("auth_account_id").references(() => account.id, {
      onDelete: "set null",
    }),
    memberExternalId: text("member_external_id").notNull(),
    scope: text("scope"),
    status: text("status").$type<typeof ChatAccountStatus.Type>().notNull(),
    permissionRequestedAt: instant("permission_requested_at"),
    importSeenAt: instant("import_seen_at"),
    searchSeededAt: instant("search_seeded_at"),
    homeOpenedAt: instant("home_opened_at"),
    createdAt: instant("created_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    sameTenant(
      "chat_accounts_workspace_fk",
      [table.workspaceId, table.organizationId],
      [chatWorkspace.id, chatWorkspace.organizationId]
    ),
    uniqueIndex("chat_accounts_workspace_user_idx").on(
      table.workspaceId,
      table.userId
    ),
    uniqueIndex("chat_accounts_auth_account_idx").on(table.authAccountId),
    unique("chat_accounts_id_org_key").on(table.id, table.organizationId),
    index("chat_accounts_workspace_member_idx").on(
      table.workspaceId,
      table.memberExternalId
    ),
    oneOf(
      "chat_accounts_status_check",
      table.status,
      ChatAccountStatus.literals
    ),
  ]
);
