import { pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../mail/columns";
import { chatWorkspace } from "./workspaces";

export const chatEmoji = pgTable(
  "chat_emoji",
  {
    workspaceId: text("workspace_id").notNull(),
    name: text("name").notNull(),
    organizationId: organizationId(),
    url: text("url"),
    aliasFor: text("alias_for"),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.name] }),
    sameTenant(
      "chat_emoji_workspace_fk",
      [table.workspaceId, table.organizationId],
      [chatWorkspace.id, chatWorkspace.organizationId]
    ),
  ]
);
