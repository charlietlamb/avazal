import { instant } from "@avazal/accounts/tables/columns";
import { primaryKey, text } from "drizzle-orm/pg-core";
import { orgId } from "../columns";
import { ledger } from "../ledger-schema";
import { ofSource } from "./sources";

export const slackChannels = ledger.table(
  "slack_channels",
  {
    orgId: orgId(),
    sourceId: text("source_id").notNull(),
    channelId: text("channel_id").notNull(),
    teamId: text("team_id").notNull(),
    name: text("name").notNull(),
    topic: text("topic").notNull().default(""),
    pauseReason: text("pause_reason"),
    checkedAt: instant("checked_at"),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.sourceId, table.channelId] }),
    ofSource("slack_channels_source_fk", table.orgId, table.sourceId),
  ]
);
