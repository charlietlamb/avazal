import type { RichText } from "@avazal/schema/chat-rich-text";
import { jsonb, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { instant, organizationId, sameTenant } from "../mail/columns";
import { chatAccount } from "./accounts";
import { chatConversation } from "./conversations";

export const chatDraft = pgTable(
  "chat_drafts",
  {
    accountId: text("account_id").notNull(),
    conversationId: text("conversation_id").notNull(),
    threadRootId: text("thread_root_id").notNull().default(""),
    organizationId: organizationId(),
    content: jsonb("content").$type<typeof RichText.Encoded>().notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.accountId, table.conversationId, table.threadRootId],
    }),
    sameTenant(
      "chat_drafts_account_fk",
      [table.accountId, table.organizationId],
      [chatAccount.id, chatAccount.organizationId]
    ),
    sameTenant(
      "chat_drafts_conversation_fk",
      [table.conversationId, table.organizationId],
      [chatConversation.id, chatConversation.organizationId]
    ),
  ]
);
