import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { index, integer, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { chatConversation } from "./conversations";
import { chatWorkspace } from "./workspaces";

export const TRACKING_STATES = ["open", "claimed", "done"] as const;

export const TRACKING_SOURCES = [
  "reaction",
  "avazal",
  "rule",
  "channel",
] as const;

export const chatTracking = pgTable(
  "chat_tracking",
  {
    organizationId: organizationId(),
    conversationId: text("conversation_id").notNull(),
    messageId: text("message_id").notNull(),
    workspaceId: text("workspace_id").notNull(),
    state: text("state").notNull(),
    ownerMemberId: text("owner_member_id"),
    requesterMemberId: text("requester_member_id"),
    source: text("source").notNull(),
    nudgeAt: instant("nudge_at"),
    runId: text("run_id"),
    workItemId: text("work_item_id"),
    linearIssueId: text("linear_issue_id"),
    pullRequestUrl: text("pull_request_url"),
    pullRequestNumber: integer("pull_request_number"),
    repo: text("repo"),
    draftId: text("draft_id"),
    shippedAt: instant("shipped_at"),
    toldAt: instant("told_at"),
    toldMessageId: text("told_message_id"),
    openedAt: instant("opened_at").notNull(),
    closedAt: instant("closed_at"),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.organizationId, table.conversationId, table.messageId],
    }),
    sameTenant(
      "chat_tracking_workspace_fk",
      [table.workspaceId, table.organizationId],
      [chatWorkspace.id, chatWorkspace.organizationId]
    ),
    sameTenant(
      "chat_tracking_conversation_fk",
      [table.conversationId, table.organizationId],
      [chatConversation.id, chatConversation.organizationId]
    ),
    index("chat_tracking_conversation_idx").on(table.conversationId),
    index("chat_tracking_owner_idx").on(
      table.organizationId,
      table.ownerMemberId,
      table.state
    ),
    index("chat_tracking_run_idx").on(table.runId),
    oneOf("chat_tracking_state_check", table.state, TRACKING_STATES),
    oneOf("chat_tracking_source_check", table.source, TRACKING_SOURCES),
  ]
);
