import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { integer, primaryKey, text } from "drizzle-orm/pg-core";
import { orgId } from "../columns";
import { ledger } from "../ledger-schema";

export const inboxDms = ledger.table(
  "inbox_dms",
  {
    orgId: orgId(),
    personId: text("person_id").notNull(),
    askId: text("ask_id").notNull(),
    mode: text("mode").notNull().default("realtime"),
    outcome: text("outcome"),
    reason: text("reason"),
    createdAt: instant("created_at").notNull(),
    settledAt: instant("settled_at"),
    attempts: integer("attempts").notNull().default(1),
    retryAt: instant("retry_at"),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.personId, table.askId] }),
    oneOf("inbox_dms_outcome_check", table.outcome, [
      "sent",
      "not_sent",
      "unknown",
      "held",
    ]),
    oneOf("inbox_dms_mode_check", table.mode, ["realtime", "digest"]),
  ]
);
