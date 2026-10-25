import { FileAccess, FileMode } from "@avazal/schema/chat-message";
import { index, integer, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { sealed, searchTerms } from "../crypto/columns";
import { instant, organizationId, sameTenant } from "../mail/columns";
import { oneOf } from "./columns";
import { chatWorkspace } from "./workspaces";

export const chatFile = pgTable(
  "chat_files",
  {
    workspaceId: text("workspace_id").notNull(),
    externalId: text("external_id").notNull(),
    organizationId: organizationId(),
    name: sealed("name").notNull(),
    title: sealed("title"),
    mimeType: text("mime_type"),
    fileType: text("file_type"),
    mode: text("mode").notNull(),
    size: integer("size"),
    urlPrivate: sealed("url_private"),
    thumbUrl: sealed("thumb_url"),
    width: integer("width"),
    height: integer("height"),
    access: text("access").notNull().default("ok"),
    deletedAt: instant("deleted_at"),
    searchTerms: searchTerms(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.externalId] }),
    sameTenant(
      "chat_files_workspace_fk",
      [table.workspaceId, table.organizationId],
      [chatWorkspace.id, chatWorkspace.organizationId]
    ),
    index("chat_files_search_terms_idx").using("gin", table.searchTerms),
    oneOf("chat_files_mode_check", table.mode, FileMode.literals),
    oneOf("chat_files_access_check", table.access, FileAccess.literals),
  ]
);
