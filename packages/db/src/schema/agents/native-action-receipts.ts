import { bigint, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { organization } from "../auth/organizations";
import { instant, oneOf } from "../columns";

export const nativeActionReceipt = pgTable(
  "native_action_receipts",
  {
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    repositoryId: bigint("repository_id", { mode: "number" }).notNull(),
    pullRequestId: bigint("pull_request_id", { mode: "number" }).notNull(),
    outcome: text("outcome", { enum: ["linked"] }).notNull(),
    createdAt: instant("created_at").notNull().defaultNow(),
  },
  (table) => [
    primaryKey({
      columns: [table.organizationId, table.repositoryId, table.pullRequestId],
      name: "native_action_receipts_pr_pk",
    }),
    oneOf("native_action_receipts_outcome_check", table.outcome, ["linked"]),
  ]
);
