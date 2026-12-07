import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { bigint, index, primaryKey, text } from "drizzle-orm/pg-core";
import { isPending, lease, orgId } from "../columns";
import { ledger } from "../ledger-schema";

export const linkJobs = ledger.table(
  "link_jobs",
  {
    orgId: orgId(),
    root: text("root").notNull(),
    linkerVersion: text("linker_version").notNull(),
    reason: text("reason"),
    dueAt: instant("due_at").notNull(),
    doneSeq: bigint("done_seq", { mode: "number" }),
    startedAt: instant("started_at"),
    finishedAt: instant("finished_at"),
    error: text("error"),
    ...lease(),
  },
  (table) => [
    primaryKey({
      columns: [table.orgId, table.root, table.linkerVersion],
    }),
    oneOf("link_jobs_state_check", table.state, [
      "pending",
      "leased",
      "done",
      "skipped",
      "failed",
    ]),
    index("link_jobs_due_idx").on(table.dueAt).where(isPending(table.state)),
  ]
);
