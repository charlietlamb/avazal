import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { ThreadStateSource } from "@avazal/schema/chat/chat";
import { boolean, index, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { chatAccount } from "./accounts";
import { chatConversation } from "./conversations";

export const chatThreadState = pgTable(
  "chat_thread_states",
  {
    accountId: text("account_id").notNull(),
    conversationId: text("conversation_id").notNull(),
    rootMessageId: text("root_message_id").notNull(),
    organizationId: organizationId(),
    following: boolean("following").notNull().default(false),
    lastReadMessageId: text("last_read_message_id"),
    lastReadAt: instant("last_read_at"),
    source: text("source").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.accountId, table.conversationId, table.rootMessageId],
    }),
    sameTenant(
      "chat_thread_states_account_fk",
      [table.accountId, table.organizationId],
      [chatAccount.id, chatAccount.organizationId]
    ),
    sameTenant(
      "chat_thread_states_conversation_fk",
      [table.conversationId, table.organizationId],
      [chatConversation.id, chatConversation.organizationId]
    ),
    index("chat_thread_states_conversation_idx").on(table.conversationId),
    oneOf(
      "chat_thread_states_source_check",
      table.source,
      ThreadStateSource.literals
    ),
  ]
);
