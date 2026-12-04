import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { SavedSource } from "@avazal/schema/chat/messages/saved";
import { index, pgTable, text, unique } from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { sealed } from "../crypto/columns";
import { chatAccount } from "./accounts";
import { chatConversation } from "./conversations";

export const chatDraft = pgTable(
  "chat_drafts",
  {
    accountId: text("account_id").notNull(),
    conversationId: text("conversation_id").notNull(),
    threadRootId: text("thread_root_id"),
    organizationId: organizationId(),
    content: sealed("content").notNull(),
    files: sealed("files"),
    source: text("source")
      .$type<typeof SavedSource.Type>()
      .notNull()
      .default("avazal"),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    unique("chat_drafts_key")
      .on(table.accountId, table.conversationId, table.threadRootId)
      .nullsNotDistinct(),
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
    index("chat_drafts_conversation_idx").on(table.conversationId),
    oneOf("chat_drafts_source_check", table.source, SavedSource.literals),
  ]
);
