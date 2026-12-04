import { instant } from "@avazal/accounts/tables/columns";
import { index, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { sealed } from "../crypto/columns";
import { chatAccount } from "./accounts";
import { chatConversation } from "./conversations";

export const chatScheduledMetadata = pgTable(
  "chat_scheduled_metadata",
  {
    accountId: text("account_id").notNull(),
    scheduledId: text("scheduled_id").notNull(),
    conversationId: text("conversation_id").notNull(),
    organizationId: organizationId(),
    sendAt: instant("send_at").notNull(),
    request: sealed("request").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.accountId, table.scheduledId] }),
    sameTenant(
      "chat_scheduled_metadata_account_fk",
      [table.accountId, table.organizationId],
      [chatAccount.id, chatAccount.organizationId]
    ),
    sameTenant(
      "chat_scheduled_metadata_conversation_fk",
      [table.conversationId, table.organizationId],
      [chatConversation.id, chatConversation.organizationId]
    ),
    index("chat_scheduled_metadata_conversation_idx").on(table.conversationId),
  ]
);
