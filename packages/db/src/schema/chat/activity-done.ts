import { instant } from "@avazal/accounts/tables/columns";
import { index, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { chatAccount } from "./accounts";
import { chatConversation } from "./conversations";

export const chatActivityDone = pgTable(
  "chat_activity_done",
  {
    accountId: text("account_id").notNull(),
    conversationId: text("conversation_id").notNull(),
    messageId: text("message_id").notNull(),
    organizationId: organizationId(),
    doneAt: instant("done_at").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.accountId, table.conversationId, table.messageId],
    }),
    sameTenant(
      "chat_activity_done_account_fk",
      [table.accountId, table.organizationId],
      [chatAccount.id, chatAccount.organizationId]
    ),
    sameTenant(
      "chat_activity_done_conversation_fk",
      [table.conversationId, table.organizationId],
      [chatConversation.id, chatConversation.organizationId]
    ),
    index("chat_activity_done_conversation_idx").on(table.conversationId),
    index("chat_activity_done_account_idx").on(
      table.accountId,
      table.doneAt.desc()
    ),
  ]
);
