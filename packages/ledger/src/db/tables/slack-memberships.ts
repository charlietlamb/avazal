import { primaryKey, text } from "drizzle-orm/pg-core";
import { orgId } from "../columns";
import { ledger } from "../ledger-schema";
import { ofSource } from "./sources";

export const slackMemberships = ledger.table(
  "slack_memberships",
  {
    orgId: orgId(),
    sourceId: text("source_id").notNull(),
    channelId: text("channel_id").notNull(),
    slackUserId: text("slack_user_id").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [
        table.orgId,
        table.sourceId,
        table.channelId,
        table.slackUserId,
      ],
    }),
    ofSource("slack_memberships_source_fk", table.orgId, table.sourceId),
  ]
);
