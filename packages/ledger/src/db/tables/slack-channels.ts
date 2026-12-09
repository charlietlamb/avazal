import { boolean, primaryKey, text } from "drizzle-orm/pg-core";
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
    restricted: boolean("restricted").notNull().default(false),
    pauseReason: text("pause_reason"),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.sourceId, table.channelId] }),
    ofSource("slack_channels_source_fk", table.orgId, table.sourceId),
  ]
);
