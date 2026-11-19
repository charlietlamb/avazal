import type { WorkItemId } from "@avazal/schema/tasks/work";
import type { WorkDevelopmentSuggestion } from "@avazal/schema/tasks/work-development";
import { sql } from "drizzle-orm";
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sameTenant } from "./columns";
import { workItem } from "./work-items";

export const workDevelopmentSuggestion = pgTable(
  "work_development_suggestion",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: text("organization_id").notNull(),
    workItemId: uuid("work_item_id").$type<WorkItemId>().notNull(),
    generation: integer("generation").notNull(),
    pullId: text("pull_id").notNull(),
    repositoryId: text("repository_id").notNull(),
    suggestedByUserId: text("suggested_by_user_id").notNull(),
    artifact: jsonb("artifact")
      .$type<Omit<WorkDevelopmentSuggestion, "id">>()
      .notNull(),
    rejected: boolean("rejected").notNull().default(false),
  },
  (t) => [
    uniqueIndex("work_development_suggestion_target_key").on(
      t.workItemId,
      t.generation,
      t.repositoryId,
      t.pullId,
      t.suggestedByUserId,
      sql`(${t.artifact}->'pull'->>'base')`,
      sql`(${t.artifact}->'pull'->>'head')`,
      sql`(${t.artifact}->'pull'->'headRepositoryId')`
    ),
    sameTenant(
      "work_development_suggestion_item_tenant_fk",
      [t.workItemId, t.organizationId],
      [workItem.id, workItem.organizationId]
    ),
  ]
);
