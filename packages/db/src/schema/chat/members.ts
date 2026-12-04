import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { MemberKind } from "@avazal/schema/chat/chat";
import { boolean, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { sealed } from "../crypto/columns";
import { chatWorkspace } from "./workspaces";

export const chatMember = pgTable(
  "chat_members",
  {
    workspaceId: text("workspace_id").notNull(),
    externalId: text("external_id").notNull(),
    organizationId: organizationId(),
    orgExternalId: text("org_external_id"),
    kind: text("kind").notNull(),
    appExternalId: text("app_external_id"),
    name: sealed("name").notNull(),
    displayName: sealed("display_name"),
    title: sealed("title"),
    email: sealed("email"),
    avatarUrl: sealed("avatar_url"),
    avatarImages: sealed("avatar_images"),
    timeZone: text("time_zone"),
    pronouns: sealed("pronouns"),
    fields: sealed("fields").notNull(),
    status: sealed("status"),
    isDeleted: boolean("is_deleted").notNull().default(false),
    isGuest: boolean("is_guest").notNull().default(false),
    isAdmin: boolean("is_admin").notNull().default(false),
    syncedAt: instant("synced_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.externalId] }),
    sameTenant(
      "chat_members_workspace_fk",
      [table.workspaceId, table.organizationId],
      [chatWorkspace.id, chatWorkspace.organizationId]
    ),
    oneOf("chat_members_kind_check", table.kind, MemberKind.literals),
  ]
);
