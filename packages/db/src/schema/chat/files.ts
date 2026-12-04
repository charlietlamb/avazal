import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { FileAccess, FileMode } from "@avazal/schema/chat/messages/message";
import {
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  unique,
} from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { sealed, searchTerms } from "../crypto/columns";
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
    preview: sealed("preview"),
    width: integer("width"),
    height: integer("height"),
    durationMs: integer("duration_ms"),
    access: text("access").notNull().default("ok"),
    editedAt: instant("edited_at"),
    deletedAt: instant("deleted_at"),
    tasksSyncedAt: instant("tasks_synced_at"),
    canvasHtml: sealed("canvas_html"),
    canvasEditedAt: instant("canvas_edited_at"),
    canvasEditedBy: text("canvas_edited_by"),
    canvasSyncedAt: instant("canvas_synced_at"),
    searchTerms: searchTerms(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.externalId] }),
    unique("chat_files_tenant_key").on(
      table.workspaceId,
      table.externalId,
      table.organizationId
    ),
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
