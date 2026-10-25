import type { ConversationProperties } from "@avazal/schema/chat";
import { ConversationKind, SharedState } from "@avazal/schema/chat";
import {
  boolean,
  index,
  jsonb,
  pgTable,
  text,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { instant, organizationId, sameTenant } from "../mail/columns";
import { oneOf } from "./columns";
import { chatWorkspace } from "./workspaces";

export const chatConversation = pgTable(
  "chat_conversations",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    workspaceId: text("workspace_id").notNull(),
    externalId: text("external_id").notNull(),
    kind: text("kind").notNull(),
    name: text("name"),
    topic: text("topic"),
    purpose: text("purpose"),
    dmMemberExternalId: text("dm_member_external_id"),
    shared: text("shared").notNull().default("none"),
    isArchived: boolean("is_archived").notNull().default(false),
    isReadOnly: boolean("is_read_only").notNull().default(false),
    properties: jsonb("properties")
      .$type<typeof ConversationProperties.Encoded>()
      .notNull(),
    createdBy: text("created_by"),
    remoteCreatedAt: instant("remote_created_at"),
    latestMessageAt: instant("latest_message_at"),
    syncedAt: instant("synced_at").notNull(),
  },
  (table) => [
    sameTenant(
      "chat_conversations_workspace_fk",
      [table.workspaceId, table.organizationId],
      [chatWorkspace.id, chatWorkspace.organizationId]
    ),
    uniqueIndex("chat_conversations_workspace_external_idx").on(
      table.workspaceId,
      table.externalId
    ),
    index("chat_conversations_workspace_latest_idx").on(
      table.workspaceId,
      table.latestMessageAt.desc()
    ),
    unique("chat_conversations_id_org_key").on(table.id, table.organizationId),
    oneOf(
      "chat_conversations_kind_check",
      table.kind,
      ConversationKind.literals
    ),
    oneOf(
      "chat_conversations_shared_check",
      table.shared,
      SharedState.literals
    ),
  ]
);
