import { instant } from "@avazal/accounts/tables/columns";
import { pgTable, primaryKey, text } from "drizzle-orm/pg-core";

export const chatRateBudget = pgTable(
  "chat_rate_budgets",
  {
    provider: text("provider").notNull(),
    workspaceExternalId: text("workspace_external_id").notNull(),
    bucket: text("bucket").notNull(),
    nextAt: instant("next_at").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.provider, table.workspaceExternalId, table.bucket],
    }),
  ]
);
