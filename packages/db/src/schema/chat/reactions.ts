import { instant } from "@avazal/accounts/tables/columns";
import {
  foreignKey,
  index,
  pgTable,
  primaryKey,
  text,
} from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { chatConversation } from "./conversations";
import { chatMessage } from "./messages";

export const chatReaction = pgTable(
  "chat_reactions",
  {
    conversationId: text("conversation_id").notNull(),
    messageId: text("message_id").notNull(),
    emoji: text("emoji").notNull(),
    memberExternalId: text("member_external_id").notNull(),
    url: text("url"),
    organizationId: organizationId(),
    workspaceId: text("workspace_id").notNull(),
    messageAuthorExternalId: text("message_author_external_id"),
    createdAt: instant("created_at").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [
        table.conversationId,
        table.messageId,
        table.emoji,
        table.memberExternalId,
      ],
    }),
    foreignKey({
      name: "chat_reactions_message_fk",
      columns: [table.conversationId, table.messageId],
      foreignColumns: [chatMessage.conversationId, chatMessage.externalId],
    }).onDelete("cascade"),
    sameTenant(
      "chat_reactions_conversation_fk",
      [table.conversationId, table.organizationId],
      [chatConversation.id, chatConversation.organizationId]
    ),
    index("chat_reactions_author_created_idx").on(
      table.workspaceId,
      table.messageAuthorExternalId,
      table.createdAt.desc().nullsFirst()
    ),
  ]
);
