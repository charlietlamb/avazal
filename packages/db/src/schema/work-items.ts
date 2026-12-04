import { instant } from "@avazal/accounts/tables/columns";
import { organization } from "@avazal/accounts/tables/organizations";
import { user } from "@avazal/accounts/tables/users";
import type { TodoProgress } from "@avazal/schema/tasks/tasks";
import type { WorkMergeBaseline } from "@avazal/schema/tasks/work-completion";
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

export const workItem = pgTable(
  "work_item",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    keyNumber: serial("key_number").notNull().unique(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    sourceProvider: text("source_provider").notNull(),
    sourceWorkspaceId: text("source_workspace_id").notNull(),
    sourceListId: text("source_list_id").notNull(),
    sourceRowId: text("source_row_id").notNull(),
    mergeEnabled: boolean("merge_enabled").notNull().default(false),
    mergeRevision: integer("merge_revision").notNull().default(0),
    mergeActorId: text("merge_actor_id").references(() => user.id, {
      onDelete: "set null",
    }),
    mergeEnabledAt: instant("merge_enabled_at"),
    mergeBaseline: jsonb("merge_baseline").$type<WorkMergeBaseline>(),
    completionVersion: integer("completion_version").notNull().default(0),
    archivedAt: instant("archived_at"),
    todoProgressVersion: integer("todo_progress_version").notNull().default(0),
    todoProgress: text("todo_progress").$type<TodoProgress>(),
    todoProgressSourceAt: instant("todo_progress_source_at"),
  },
  (table) => [
    unique("work_item_tenant_unique").on(table.id, table.organizationId),
    unique("work_item_source_unique").on(
      table.organizationId,
      table.sourceProvider,
      table.sourceWorkspaceId,
      table.sourceListId,
      table.sourceRowId
    ),
  ]
);
