import { instant } from "@avazal/accounts/tables/columns";
import { index, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { agentIdentity } from "../auth/agent-identities";
import { chatConversation } from "../chat/conversations";
import { organizationId, sameTenant } from "../columns";

export const agentThread = pgTable(
  "agent_threads",
  {
    identityId: text("identity_id").notNull(),
    organizationId: organizationId(),
    conversationId: text("conversation_id").notNull(),
    rootMessageId: text("root_message_id").notNull(),
    createdAt: instant("created_at").notNull(),
    spokeAt: instant("spoke_at").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.identityId, table.conversationId, table.rootMessageId],
    }),
    index("agent_threads_root_idx").on(
      table.conversationId,
      table.rootMessageId,
      table.spokeAt.desc()
    ),
    sameTenant(
      "agent_threads_identity_fk",
      [table.identityId, table.organizationId],
      [agentIdentity.id, agentIdentity.organizationId]
    ),
    sameTenant(
      "agent_threads_conversation_fk",
      [table.conversationId, table.organizationId],
      [chatConversation.id, chatConversation.organizationId]
    ),
  ]
);

export const agentWake = pgTable(
  "agent_wakes",
  {
    conversationId: text("conversation_id").notNull(),
    messageId: text("message_id").notNull(),
    organizationId: organizationId(),
    createdAt: instant("created_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.conversationId, table.messageId] }),
    sameTenant(
      "agent_wakes_conversation_fk",
      [table.conversationId, table.organizationId],
      [chatConversation.id, chatConversation.organizationId]
    ),
  ]
);
