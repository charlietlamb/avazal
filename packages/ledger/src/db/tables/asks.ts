import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { sql } from "drizzle-orm";
import { index, primaryKey, text, uniqueIndex } from "drizzle-orm/pg-core";
import { StoredAskReason } from "../../asks/ask-reason";
import { AskKind } from "../../schema/inbox";
import { forwardRange, isNull, orgId, seq, untilSeq } from "../columns";
import { ledger } from "../ledger-schema";

export const asks = ledger.table(
  "asks",
  {
    orgId: orgId(),
    id: text("id").notNull(),
    root: text("root").notNull(),
    addressee: text("addressee").notNull(),
    asker: text("asker").notNull(),
    kind: text("kind").notNull(),
    reason: text("reason").notNull(),
    firstEventId: text("first_event_id").notNull(),
    lastEventId: text("last_event_id").notNull(),
    lastAskedAt: instant("last_asked_at").notNull(),
    seq: seq(),
    untilSeq: untilSeq(),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.id, table.seq] }),
    forwardRange("asks_range_check", table.seq, table.untilSeq),
    oneOf("asks_kind_check", table.kind, AskKind.literals),
    oneOf("asks_reason_check", table.reason, StoredAskReason.literals),
    uniqueIndex("asks_current_idx")
      .on(table.orgId, table.id)
      .where(isNull(table.untilSeq)),
    index("asks_open_idx")
      .on(table.orgId, table.addressee, sql`${table.lastAskedAt} desc`)
      .where(isNull(table.untilSeq)),
    index("asks_root_idx")
      .on(table.orgId, table.root)
      .where(isNull(table.untilSeq)),
    index("asks_addressee_idx").on(
      table.orgId,
      table.addressee,
      sql`${table.lastAskedAt} desc`
    ),
  ]
);
