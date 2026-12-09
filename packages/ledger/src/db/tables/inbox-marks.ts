import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { bigint, primaryKey, text } from "drizzle-orm/pg-core";
import { orgId } from "../columns";
import { ledger } from "../ledger-schema";

export const inboxMarks = ledger.table(
  "inbox_marks",
  {
    orgId: orgId(),
    personId: text("person_id").notNull(),
    askId: text("ask_id").notNull(),
    keptSeq: bigint("kept_seq", { mode: "number" }),
    keptEventAt: instant("kept_event_at"),
    doneSeq: bigint("done_seq", { mode: "number" }),
    snoozedUntil: instant("snoozed_until"),
    dismissed: text("dismissed"),
    seenSeq: bigint("seen_seq", { mode: "number" }),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.personId, table.askId] }),
    oneOf("inbox_marks_dismissed_check", table.dismissed, [
      "not_mine",
      "not_ask",
    ]),
  ]
);
