import { instant } from "@avazal/accounts/tables/columns";
import { primaryKey, text } from "drizzle-orm/pg-core";
import { orgId } from "../columns";
import { ledger } from "../ledger-schema";
import { ofSource } from "./sources";

export const slackHomeUsers = ledger.table(
  "slack_home_users",
  {
    orgId: orgId(),
    sourceId: text("source_id").notNull(),
    slackUserId: text("slack_user_id").notNull(),
    openedAt: instant("opened_at").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.orgId, table.sourceId, table.slackUserId],
    }),
    ofSource("slack_home_users_source_fk", table.orgId, table.sourceId),
  ]
);
