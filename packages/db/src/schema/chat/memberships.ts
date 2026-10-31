import { boolean, index, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { instant, organizationId, sameTenant } from "../columns";
import { chatAccount } from "./accounts";
import { chatConversation } from "./conversations";

export const chatMembership = pgTable(
  "chat_memberships",
  {
    accountId: text("account_id").notNull(),
    conversationId: text("conversation_id").notNull(),
    organizationId: organizationId(),
    workspaceId: text("workspace_id").notNull(),
    lastReadMessageId: text("last_read_message_id"),
    lastReadAt: instant("last_read_at"),
    muted: boolean("muted").notNull().default(false),
    closed: boolean("closed").notNull().default(false),
    preview: boolean("preview").notNull().default(false),
    joinedAt: instant("joined_at").notNull(),
    leftAt: instant("left_at"),
  },
  (table) => [
    primaryKey({ columns: [table.accountId, table.conversationId] }),
    sameTenant(
      "chat_memberships_account_fk",
      [table.accountId, table.organizationId],
      [chatAccount.id, chatAccount.organizationId]
    ),
    sameTenant(
      "chat_memberships_conversation_fk",
      [table.conversationId, table.organizationId],
      [chatConversation.id, chatConversation.organizationId]
    ),
    index("chat_memberships_conversation_idx").on(table.conversationId),
  ]
);
