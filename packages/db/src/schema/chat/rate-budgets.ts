import { pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { instant } from "../mail/columns";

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
