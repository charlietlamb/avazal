import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { organization } from "@avazal/accounts/tables/organizations";
import {
  DEFAULT_HISTORY_DAYS,
  ImportMode,
  WorkspacePlan,
  WorkspaceStatus,
} from "@avazal/schema/chat/chat";
import { ChatProviderId } from "@avazal/schema/chat/ids";
import {
  bigint,
  index,
  integer,
  pgTable,
  text,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sealed } from "../crypto/columns";

export const chatWorkspace = pgTable(
  "chat_workspaces",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    provider: text("provider").$type<typeof ChatProviderId.Type>().notNull(),
    externalId: text("external_id").notNull(),
    name: sealed("name").notNull(),
    domain: sealed("domain"),
    iconUrl: sealed("icon_url"),
    plan: text("plan").$type<typeof WorkspacePlan.Type>(),
    status: text("status").$type<typeof WorkspaceStatus.Type>().notNull(),
    statusReason: text("status_reason"),
    ownAppId: text("own_app_id"),
    retentionDays: integer("retention_days"),
    historyDays: integer("history_days")
      .notNull()
      .default(DEFAULT_HISTORY_DAYS),
    importMode: text("import_mode")
      .$type<typeof ImportMode.Type>()
      .notNull()
      .default("all"),
    eventSeq: bigint("event_seq", { mode: "number" }).notNull().default(0),
    createdAt: instant("created_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("chat_workspaces_org_provider_external_idx").on(
      table.organizationId,
      table.provider,
      table.externalId
    ),
    unique("chat_workspaces_id_org_key").on(table.id, table.organizationId),
    index("chat_workspaces_provider_external_idx").on(
      table.provider,
      table.externalId
    ),
    oneOf(
      "chat_workspaces_provider_check",
      table.provider,
      ChatProviderId.literals
    ),
    oneOf("chat_workspaces_plan_check", table.plan, WorkspacePlan.literals),
    oneOf(
      "chat_workspaces_status_check",
      table.status,
      WorkspaceStatus.literals
    ),
    oneOf(
      "chat_workspaces_import_mode_check",
      table.importMode,
      ImportMode.literals
    ),
  ]
);
