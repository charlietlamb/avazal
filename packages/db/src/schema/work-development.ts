import { instant } from "@avazal/accounts/tables/columns";
import type { ConversationId } from "@avazal/schema/chat/ids";
import type { WorkItemId } from "@avazal/schema/tasks/work";
import type { WorkDevelopment } from "@avazal/schema/tasks/work-development";
import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  uuid,
} from "drizzle-orm/pg-core";
import { sameTenant } from "./columns";
import { githubInstallation } from "./github-work";
import { workItem } from "./work-items";

export const workDevelopment = pgTable(
  "work_development",
  {
    workItemId: uuid("work_item_id").$type<WorkItemId>().primaryKey(),
    organizationId: text("organization_id").notNull(),
    installationId: text("installation_id").notNull(),
    repositoryId: text("repository_id").notNull(),
    conversationId: text("conversation_id").$type<ConversationId>().notNull(),
    linkedByUserId: text("linked_by_user_id").notNull(),
    revision: integer("revision").notNull(),
    linkedAt: instant("linked_at").notNull().defaultNow(),
    observedAt: instant("observed_at").notNull(),
    pollAttemptedAt: instant("poll_attempted_at"),
    projection: jsonb("projection").$type<WorkDevelopment>(),
  },
  (t) => [
    sameTenant(
      "work_development_item_tenant_fk",
      [t.workItemId, t.organizationId],
      [workItem.id, workItem.organizationId]
    ),
    sameTenant(
      "work_development_installation_tenant_fk",
      [t.installationId, t.organizationId],
      [githubInstallation.id, githubInstallation.organizationId]
    ),
    index("work_development_repo_idx").on(t.installationId, t.repositoryId),
  ]
);
