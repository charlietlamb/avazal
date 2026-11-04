import {
  foreignKey,
  integer,
  pgTable,
  primaryKey,
  text,
} from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { chatConversation } from "./conversations";
import { chatMessage } from "./messages";

export const chatMessageFile = pgTable(
  "chat_message_files",
  {
    conversationId: text("conversation_id").notNull(),
    messageId: text("message_id").notNull(),
    fileExternalId: text("file_external_id").notNull(),
    organizationId: organizationId(),
    workspaceId: text("workspace_id").notNull(),
    position: integer("position").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.conversationId, table.messageId, table.fileExternalId],
    }),
    foreignKey({
      name: "chat_message_files_message_fk",
      columns: [table.conversationId, table.messageId],
      foreignColumns: [chatMessage.conversationId, chatMessage.externalId],
    }).onDelete("cascade"),
    sameTenant(
      "chat_message_files_conversation_fk",
      [table.conversationId, table.organizationId],
      [chatConversation.id, chatConversation.organizationId]
    ),
  ]
);
