import { instant } from "@avazal/accounts/tables/columns";
import type { ChatFeedEvent } from "@avazal/schema/chat/chat";
import {
  bigint,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
} from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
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
    index("chat_events_created_idx").on(table.createdAt),
  ]
);
