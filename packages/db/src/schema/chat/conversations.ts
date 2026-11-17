import { ConversationKind, SharedState } from "@avazal/schema/chat/chat";
import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  pgTable,
  text,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { instant, oneOf, organizationId, sameTenant } from "../columns";
import { sealed } from "../crypto/columns";
import { chatAccount } from "./accounts";
import { chatWorkspace } from "./workspaces";

export const chatConversation = pgTable(
  "chat_conversations",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    workspaceId: text("workspace_id").notNull(),
    externalId: text("external_id").notNull(),
    kind: text("kind").notNull(),
    name: sealed("name"),
    topic: sealed("topic"),
    purpose: sealed("purpose"),
    dmMemberExternalId: text("dm_member_external_id"),
    shared: text("shared").notNull().default("none"),
    isArchived: boolean("is_archived").notNull().default(false),
    isReadOnly: boolean("is_read_only").notNull().default(false),
    importEnabled: boolean("import_enabled").notNull().default(false),
    properties: sealed("properties").notNull(),
    createdBy: text("created_by"),
    remoteCreatedAt: instant("remote_created_at"),
    latestMessageAt: instant("latest_message_at"),
    syncedAt: instant("synced_at").notNull(),
    liveSince: instant("live_since"),
    backfillPageToken: text("backfill_page_token"),
    backfillProgressAt: instant("backfill_progress_at"),
    backfillCompletedAt: instant("backfill_completed_at"),
    historyRefusedAt: instant("history_refused_at"),
    backfillClaimedBy: text("backfill_claimed_by").references(
      () => chatAccount.id,
      { onDelete: "set null" }
    ),
    searchProgressAt: instant("search_progress_at"),
    searchCompletedAt: instant("search_completed_at"),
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
    index("chat_conversations_backfill_claimed_by_idx")
      .on(table.backfillClaimedBy)
      .where(sql`${table.backfillClaimedBy} is not null`),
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
