import {
  foreignKey,
  integer,
  pgTable,
  primaryKey,
  text,
} from "drizzle-orm/pg-core";
import { organizationId } from "../mail/columns";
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
      columns: [table.conversationId, table.messageId, table.organizationId],
      foreignColumns: [
        chatMessage.conversationId,
        chatMessage.externalId,
        chatMessage.organizationId,
      ],
    }).onDelete("cascade"),
  ]
);
