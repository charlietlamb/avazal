import type { ChatFeedEvent } from "@avazal/schema/chat";
import { bigint, jsonb, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { instant, organizationId, sameTenant } from "../mail/columns";
import { chatWorkspace } from "./workspaces";

export const chatEvent = pgTable(
  "chat_events",
  {
    workspaceId: text("workspace_id").notNull(),
    seq: bigint("seq", { mode: "number" }).notNull(),
    organizationId: organizationId(),
    conversationId: text("conversation_id"),
    type: text("type").notNull(),
    payload: jsonb("payload").$type<typeof ChatFeedEvent.Encoded>().notNull(),
    createdAt: instant("created_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.seq] }),
    sameTenant(
      "chat_events_workspace_fk",
      [table.workspaceId, table.organizationId],
      [chatWorkspace.id, chatWorkspace.organizationId]
    ),
  ]
);
