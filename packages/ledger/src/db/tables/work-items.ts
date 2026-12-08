import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { sql } from "drizzle-orm";
import { index, primaryKey, text } from "drizzle-orm/pg-core";
import { WorkState } from "../../schema/work";
import { orgId, seq } from "../columns";
import { ledger } from "../ledger-schema";

export const workItems = ledger.table(
  "work_items",
  {
    orgId: orgId(),
    id: text("id").notNull(),
    state: text("state").notNull(),
    anchor: text("anchor").notNull(),
    mergedInto: text("merged_into"),
    openedAt: instant("opened_at").notNull(),
    lastAt: instant("last_at").notNull(),
    seq: seq(),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.id] }),
    index("work_items_last_idx").on(
      table.orgId,
      sql`${table.lastAt} desc`,
      sql`${table.id} desc`
    ),
    oneOf("work_items_state_check", table.state, WorkState.literals),
  ]
);
