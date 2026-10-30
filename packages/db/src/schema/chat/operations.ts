import { index, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { instant, organizationId, sameTenant } from "../columns";
import { sealed } from "../crypto/columns";
import { chatAccount } from "./accounts";

export const chatOperation = pgTable(
  "chat_operation",
  {
    accountId: text("account_id").notNull(),
    operationId: text("operation_id").notNull(),
    organizationId: organizationId(),
    createdAt: instant("created_at").notNull(),
    record: sealed("record").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.accountId, table.operationId] }),
    index("chat_operation_account_created_idx").on(
      table.accountId,
      table.createdAt
    ),
    index("chat_operation_created_idx").on(table.createdAt),
    sameTenant(
      "chat_operation_account_fk",
      [table.accountId, table.organizationId],
      [chatAccount.id, chatAccount.organizationId]
    ),
  ]
);
