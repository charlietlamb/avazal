import { instant } from "@avazal/accounts/tables/columns";
import { foreignKey, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { chatConversation } from "./conversations";
import { chatMessage } from "./messages";

export const chatReactionRemoval = pgTable(
  "chat_reaction_removals",
  {
    conversationId: text("conversation_id").notNull(),
    messageId: text("message_id").notNull(),
    emoji: text("emoji").notNull(),
    memberExternalId: text("member_external_id").notNull(),
    organizationId: organizationId(),
    removedAt: instant("removed_at").notNull(),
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
      name: "chat_reaction_removals_message_fk",
      columns: [table.conversationId, table.messageId],
      foreignColumns: [chatMessage.conversationId, chatMessage.externalId],
    }).onDelete("cascade"),
    sameTenant(
      "chat_reaction_removals_conversation_fk",
      [table.conversationId, table.organizationId],
      [chatConversation.id, chatConversation.organizationId]
    ),
  ]
);
