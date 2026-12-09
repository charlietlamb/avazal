import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { integer, primaryKey, text } from "drizzle-orm/pg-core";
import { orgId } from "../columns";
import { ledger } from "../ledger-schema";
import { ofSource } from "./sources";

export const sourceTargets = ledger.table(
  "source_targets",
  {
    orgId: orgId(),
    sourceId: text("source_id").notNull(),
    target: text("target").notNull(),
    state: text("state").notNull(),
    backfillDays: integer("backfill_days").notNull().default(7),
    backfillBatchId: text("backfill_batch_id"),
    generation: integer("generation").notNull().default(1),
    via: text("via").notNull().default("personal"),
    chosenBy: text("chosen_by").notNull(),
    chosenAt: instant("chosen_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.sourceId, table.target] }),
    ofSource("source_targets_source_fk", table.orgId, table.sourceId),
    oneOf("source_targets_via_check", table.via, ["personal", "organization"]),
    oneOf("source_targets_state_check", table.state, [
      "recording",
      "paused",
      "removed",
      "stopped",
    ]),
  ]
);
