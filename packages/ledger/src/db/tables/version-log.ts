import { oneOf } from "@avazal/accounts/tables/columns";
import { index, primaryKey, text } from "drizzle-orm/pg-core";
import { nextSeq, orgId } from "../columns";
import { ledger } from "../ledger-schema";

const VERSION_CHANGES = [
  "append",
  "replay",
  "quarantine",
  "reactivate",
] as const;

export const versionLog = ledger.table(
  "version_log",
  {
    orgId: orgId(),
    seq: nextSeq(),
    logicalId: text("logical_id").notNull(),
    eventId: text("event_id"),
    change: text("change").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.seq] }),
    oneOf("version_log_change_check", table.change, VERSION_CHANGES),
    index("version_log_logical_idx").on(
      table.orgId,
      table.logicalId,
      table.seq
    ),
  ]
);
