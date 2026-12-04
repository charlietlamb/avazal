import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { boolean, integer, primaryKey, text } from "drizzle-orm/pg-core";
import { orgId } from "../columns";
import { ledger } from "../ledger-schema";
import { ofSource } from "./sources";

export const slackBackfills = ledger.table(
  "slack_backfills",
  {
    orgId: orgId(),
    batchId: text("batch_id").notNull(),
    sourceId: text("source_id").notNull(),
    channelId: text("channel_id").notNull(),
    generation: integer("generation").notNull(),
    depthDays: integer("depth_days").notNull(),
    state: text("state").notNull().default("running"),
    historyCursor: text("history_cursor"),
    historyDone: boolean("history_done").notNull().default(false),
    threads: text("threads").array().notNull(),
    thread: text("thread"),
    replyCursor: text("reply_cursor"),
    pages: integer("pages").notNull().default(0),
    startedAt: instant("started_at").notNull(),
    completedAt: instant("completed_at"),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.batchId] }),
    ofSource("slack_backfills_source_fk", table.orgId, table.sourceId),
    oneOf("slack_backfills_state_check", table.state, [
      "running",
      "done",
      "stopped",
    ]),
  ]
);
