import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { organization } from "@avazal/accounts/tables/organizations";
import type {
  CaptainSnapshot,
  Target,
} from "@avazal/schema/agents/runs/harness";
import {
  AgentHandoffMode,
  type AgentRef,
  type ClaimLink,
  ClaimSource,
} from "@avazal/schema/tasks/agent-claim";
import type { FieldSync } from "@avazal/schema/tasks/tasks";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import { sql } from "drizzle-orm";
import {
  boolean,
  foreignKey,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { agentRun } from "./agents/coding-agents";
import { organizationId, sameTenant } from "./columns";
import { sealed } from "./crypto/columns";
import { workItem } from "./work-items";

export const todoField = pgTable(
  "todo_field",
  {
    id: uuid("id").primaryKey(),
    organizationId: organizationId().references(() => organization.id, {
      onDelete: "cascade",
    }),
    sourceProvider: text("source_provider").notNull(),
    sourceWorkspaceId: text("source_workspace_id").notNull(),
    sourceListId: text("source_list_id").notNull(),
    definition: sealed("definition").notNull(),
    agent: boolean("agent").notNull(),
    defaultVisible: boolean("default_visible").notNull(),
    afterFieldId: text("after_field_id"),
    slackColumnId: text("slack_column_id"),
    sync: jsonb("sync").$type<FieldSync>(),
    createdByUserId: text("created_by_user_id").notNull(),
    createdAt: instant("created_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    unique("todo_field_tenant_unique").on(table.id, table.organizationId),
    index("todo_field_source_idx").on(
      table.organizationId,
      table.sourceProvider,
      table.sourceWorkspaceId,
      table.sourceListId
    ),
    uniqueIndex("todo_field_agent_unique")
      .on(
        table.organizationId,
        table.sourceProvider,
        table.sourceWorkspaceId,
        table.sourceListId
      )
      .where(sql`${table.agent}`),
  ]
);

export const todoFieldValue = pgTable(
  "todo_field_value",
  {
    fieldId: uuid("field_id").notNull(),
    workItemId: uuid("work_item_id").$type<WorkItemId>().notNull(),
    organizationId: organizationId(),
    value: sealed("value").notNull(),
    updatedByUserId: text("updated_by_user_id").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.fieldId, table.workItemId] }),
    index("todo_field_value_item_idx").on(table.workItemId),
    sameTenant(
      "todo_field_value_field_fk",
      [table.fieldId, table.organizationId],
      [todoField.id, todoField.organizationId]
    ),
    sameTenant(
      "todo_field_value_item_fk",
      [table.workItemId, table.organizationId],
      [workItem.id, workItem.organizationId]
    ),
  ]
);

export const todoActivity = pgTable(
  "todo_activity",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: organizationId(),
    workItemId: uuid("work_item_id").$type<WorkItemId>().notNull(),
    fieldId: uuid("field_id").notNull(),
    actorUserId: text("actor_user_id").notNull(),
    change: sealed("change").notNull(),
    at: instant("at").notNull(),
  },
  (table) => [
    index("todo_activity_item_idx").on(table.workItemId, table.at, table.id),
    sameTenant(
      "todo_activity_field_fk",
      [table.fieldId, table.organizationId],
      [todoField.id, todoField.organizationId]
    ),
    sameTenant(
      "todo_activity_item_fk",
      [table.workItemId, table.organizationId],
      [workItem.id, workItem.organizationId]
    ),
  ]
);

export const todoViewField = pgTable(
  "todo_view_field",
  {
    fieldId: uuid("field_id").notNull(),
    viewId: text("view_id").notNull(),
    organizationId: organizationId(),
    visible: boolean("visible").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.fieldId, table.viewId] }),
    sameTenant(
      "todo_view_field_field_fk",
      [table.fieldId, table.organizationId],
      [todoField.id, todoField.organizationId]
    ),
  ]
);

export const workItemAgentClaim = pgTable(
  "work_item_agent_claim",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workItemId: uuid("work_item_id").$type<WorkItemId>().notNull(),
    organizationId: organizationId(),
    agent: jsonb("agent").$type<AgentRef>().notNull(),
    target: jsonb("target").$type<Target>(),
    captain: jsonb("captain").$type<CaptainSnapshot>(),
    runId: text("run_id"),
    launchRunId: text("launch_run_id"),
    handoffMode: text("handoff_mode").$type<AgentHandoffMode>(),
    conversationId: text("conversation_id"),
    informedAt: instant("informed_at"),
    deliveryRunId: text("delivery_run_id"),
    instructions: sealed("instructions"),
    linkedFrom: text("linked_from").notNull(),
    viaUserId: text("via_user_id"),
    links: jsonb("links").$type<readonly ClaimLink[]>().notNull(),
    heartbeatAt: instant("heartbeat_at"),
    createdAt: instant("created_at").notNull(),
    endedAt: instant("ended_at"),
  },
  (table) => [
    uniqueIndex("work_item_agent_claim_active_unique")
      .on(table.workItemId)
      .where(sql`${table.endedAt} is null`),
    oneOf(
      "work_item_agent_claim_handoff_mode_check",
      table.handoffMode,
      AgentHandoffMode.literals
    ),
    index("work_item_agent_claim_queued_idx")
      .on(table.organizationId, table.viaUserId)
      .where(
        sql`${table.endedAt} is null and ${table.handoffMode} = 'inform' and ${table.informedAt} is null`
      ),
    oneOf(
      "work_item_agent_claim_linked_from_check",
      table.linkedFrom,
      ClaimSource.literals
    ),
    sameTenant(
      "work_item_agent_claim_item_fk",
      [table.workItemId, table.organizationId],
      [workItem.id, workItem.organizationId]
    ),
    foreignKey({
      name: "work_item_agent_claim_run_fk",
      columns: [table.runId, table.organizationId],
      foreignColumns: [agentRun.id, agentRun.organizationId],
    }).onDelete("set null"),
  ]
);
