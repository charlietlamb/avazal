import { index, primaryKey, text, uniqueIndex } from "drizzle-orm/pg-core";
import { forwardRange, isNull, orgId, seq, untilSeq } from "../columns";
import { ledger } from "../ledger-schema";

export const currentVersions = ledger.table(
  "current_versions",
  {
    orgId: orgId(),
    logicalId: text("logical_id").notNull(),
    eventId: text("event_id").notNull(),
    seq: seq(),
    untilSeq: untilSeq(),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.logicalId, table.seq] }),
    forwardRange("current_versions_range_check", table.seq, table.untilSeq),
    uniqueIndex("current_versions_current_idx")
      .on(table.orgId, table.logicalId)
      .where(isNull(table.untilSeq)),
    index("current_versions_event_idx").on(
      table.orgId,
      table.eventId,
      table.seq
    ),
  ]
);
