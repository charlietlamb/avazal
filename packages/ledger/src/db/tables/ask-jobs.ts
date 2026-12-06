import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { index, primaryKey, text } from "drizzle-orm/pg-core";
import { isPending, lease, orgId } from "../columns";
import { ledger } from "../ledger-schema";

export const askJobs = ledger.table(
  "ask_jobs",
  {
    orgId: orgId(),
    eventId: text("event_id").notNull(),
    reason: text("reason"),
    questions: text("questions").array(),
    subjectAskId: text("subject_ask_id"),
    subjectEventId: text("subject_event_id"),
    dueAt: instant("due_at").notNull(),
    ...lease(),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.eventId] }),
    oneOf("ask_jobs_state_check", table.state, [
      "pending",
      "leased",
      "done",
      "skipped",
      "failed",
    ]),
    index("ask_jobs_due_idx").on(table.dueAt).where(isPending(table.state)),
  ]
);
