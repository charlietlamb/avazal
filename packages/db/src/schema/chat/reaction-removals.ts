import { instant } from "@avazal/accounts/tables/columns";
import { pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { chatConversation } from "./conversations";
import { messageCascade } from "./message-cascade";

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
    messageCascade("chat_reaction_removals_message_fk", table),
    sameTenant(
      "chat_reaction_removals_conversation_fk",
      [table.conversationId, table.organizationId],
      [chatConversation.id, chatConversation.organizationId]
    ),
  ]
);
