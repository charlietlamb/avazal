import { pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../mail/columns";
import { chatConversation } from "./conversations";

export const chatConversationMember = pgTable(
  "chat_conversation_members",
  {
    conversationId: text("conversation_id").notNull(),
    memberExternalId: text("member_external_id").notNull(),
    organizationId: organizationId(),
    workspaceId: text("workspace_id").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.conversationId, table.memberExternalId] }),
    sameTenant(
      "chat_conversation_members_conversation_fk",
      [table.conversationId, table.organizationId],
      [chatConversation.id, chatConversation.organizationId]
    ),
  ]
);
