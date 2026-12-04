import { instant } from "@avazal/accounts/tables/columns";
import type { ConversationId } from "@avazal/schema/chat/ids";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import type {
  WorkCompletionOrigin,
  WorkCompletionState,
} from "@avazal/schema/tasks/work-completion";
import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { sameTenant } from "./columns";
import { workItem } from "./work-items";

export const workCompletion = pgTable(
  "work_completion",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: text("organization_id").notNull(),
    workItemId: uuid("work_item_id").$type<WorkItemId>().notNull(),
    actorId: text("actor_id").notNull(),
    conversationId: text("conversation_id").$type<ConversationId>().notNull(),
    fieldId: text("field_id").notNull(),
    version: integer("version").notNull(),
    causeKey: text("cause_key").notNull(),
    origin: text("origin").$type<WorkCompletionOrigin>().notNull(),
    desired: boolean("desired").notNull(),
    ruleRevision: integer("rule_revision"),
    linkRevision: integer("link_revision"),
    pullNumber: integer("pull_number"),
    state: text("state").$type<WorkCompletionState>().notNull(),
    changed: boolean("changed").notNull().default(false),
    fence: integer("fence").notNull().default(0),
    leaseUntil: instant("lease_until"),
    dueAt: instant("due_at"),
  },
  (t) => [
    sameTenant(
      "work_completion_item_tenant_fk",
      [t.workItemId, t.organizationId],
      [workItem.id, workItem.organizationId]
    ),
    unique("work_completion_version_unique").on(t.workItemId, t.version),
    unique("work_completion_cause_unique").on(t.workItemId, t.causeKey),
    index("work_completion_due_idx").on(t.dueAt),
  ]
);
