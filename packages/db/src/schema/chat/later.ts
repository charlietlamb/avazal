import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { LaterState, SavedSource } from "@avazal/schema/chat/messages/saved";
import { index, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { chatAccount } from "./accounts";
import { chatConversation } from "./conversations";

export const chatLater = pgTable(
  "chat_later",
  {
    accountId: text("account_id").notNull(),
    conversationId: text("conversation_id").notNull(),
    messageId: text("message_id").notNull(),
    organizationId: organizationId(),
    state: text("state").$type<typeof LaterState.Type>().notNull(),
    source: text("source")
      .$type<typeof SavedSource.Type>()
      .notNull()
      .default("avazal"),
    remindAt: instant("remind_at"),
    savedAt: instant("saved_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.accountId, table.conversationId, table.messageId],
    }),
    sameTenant(
      "chat_later_account_fk",
      [table.accountId, table.organizationId],
      [chatAccount.id, chatAccount.organizationId]
    ),
    sameTenant(
      "chat_later_conversation_fk",
      [table.conversationId, table.organizationId],
      [chatConversation.id, chatConversation.organizationId]
    ),
    index("chat_later_conversation_idx").on(table.conversationId),
    oneOf("chat_later_state_check", table.state, LaterState.literals),
    oneOf("chat_later_source_check", table.source, SavedSource.literals),
    index("chat_later_account_state_idx").on(
      table.accountId,
      table.state,
      table.savedAt.desc()
    ),
  ]
);
