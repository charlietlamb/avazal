import { instant } from "@avazal/accounts/tables/columns";
import { bytea } from "@avazal/db-client/columns";
import { boolean, primaryKey, text, unique } from "drizzle-orm/pg-core";
import { orgId } from "../columns";
import { ledger } from "../ledger-schema";
import { ofSource } from "./sources";

export const slackInstalls = ledger.table(
  "slack_installs",
  {
    orgId: orgId(),
    sourceId: text("source_id").notNull(),
    workspaceKey: text("workspace_key").notNull(),
    apiAppId: text("api_app_id").notNull(),
    teamId: text("team_id").notNull(),
    enterpriseId: text("enterprise_id"),
    isEnterpriseInstall: boolean("is_enterprise_install").notNull(),
    botUserId: text("bot_user_id").notNull(),
    scopes: text("scopes").array().notNull(),
    botToken: bytea("bot_token"),
    installedBy: text("installed_by").notNull(),
    installedAt: instant("installed_at").notNull(),
    disabledAt: instant("disabled_at"),
    shreddedAt: instant("shredded_at"),
    membersMayChoose: boolean("members_may_choose").notNull().default(false),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.sourceId] }),
    ofSource("slack_installs_source_fk", table.orgId, table.sourceId),
    unique("slack_installs_workspace_key").on(table.workspaceKey),
  ]
);
