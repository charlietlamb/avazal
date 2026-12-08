import { instant } from "@avazal/accounts/tables/columns";
import { index, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { chatConversation } from "./conversations";
import { messageCascade } from "./message-cascade";

export const chatMention = pgTable(
  "chat_mentions",
  {
    conversationId: text("conversation_id").notNull(),
    messageId: text("message_id").notNull(),
    target: text("target").notNull(),
    organizationId: organizationId(),
    workspaceId: text("workspace_id").notNull(),
    sentAt: instant("sent_at").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.conversationId, table.messageId, table.target],
    }),
    messageCascade("chat_mentions_message_fk", table),
    sameTenant(
      "chat_mentions_conversation_fk",
      [table.conversationId, table.organizationId],
      [chatConversation.id, chatConversation.organizationId]
    ),
    index("chat_mentions_target_idx").on(
      table.workspaceId,
      table.target,
      table.sentAt.desc()
    ),
  ]
);
