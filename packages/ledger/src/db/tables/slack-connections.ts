import { instant } from "@avazal/accounts/tables/columns";
import { bytea } from "@avazal/db-client/columns";
import { boolean, index, primaryKey, text, uuid } from "drizzle-orm/pg-core";
import { orgId } from "../columns";
import { ledger } from "../ledger-schema";
import { ofSource } from "./sources";

export const slackConnections = ledger.table(
  "slack_connections",
  {
    orgId: orgId(),
    sourceId: text("source_id").notNull(),
    slackUserId: text("slack_user_id").notNull(),
    userId: text("user_id").notNull(),
    personId: text("person_id").notNull(),
    token: bytea("token"),
    scopes: text("scopes").array().notNull(),
    bot: boolean("bot").notNull().default(false),
    botGrantGeneration: uuid("bot_grant_generation"),
    connectedAt: instant("connected_at").notNull(),
    dmsFrom: instant("dms_from").notNull().defaultNow(),
    syncedAt: instant("synced_at"),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.sourceId, table.slackUserId] }),
    ofSource("slack_connections_source_fk", table.orgId, table.sourceId),
    index("slack_connections_user_idx").on(
      table.orgId,
      table.sourceId,
      table.userId
    ),
    index("slack_connections_synced_idx").on(table.syncedAt),
  ]
);
