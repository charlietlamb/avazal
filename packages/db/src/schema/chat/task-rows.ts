import { instant } from "@avazal/accounts/tables/columns";
import {
  boolean,
  integer,
  pgTable,
  primaryKey,
  text,
} from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { sealed } from "../crypto/columns";
import { chatWorkspace } from "./workspaces";

export const chatTaskRow = pgTable(
  "chat_task_rows",
  {
    workspaceId: text("workspace_id").notNull(),
    fileId: text("file_id").notNull(),
    itemId: text("item_id").notNull(),
    organizationId: organizationId(),
    title: sealed("title").notNull(),
    assigneeIds: text("assignee_ids").array().notNull(),
    creatorId: text("creator_id"),
    status: text("status"),
    done: boolean("done").notNull(),
    commentCount: integer("comment_count").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.fileId, table.itemId] }),
    sameTenant(
      "chat_task_rows_workspace_fk",
      [table.workspaceId, table.organizationId],
      [chatWorkspace.id, chatWorkspace.organizationId]
    ),
  ]
);
