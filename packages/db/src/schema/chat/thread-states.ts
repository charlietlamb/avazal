import { ThreadStateSource } from "@avazal/schema/chat";
import { boolean, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../mail/columns";
import { chatAccount } from "./accounts";
import { oneOf } from "./columns";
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
    oneOf(
      "chat_thread_states_source_check",
      table.source,
      ThreadStateSource.literals
    ),
  ]
);
