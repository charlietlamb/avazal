import { instant } from "@avazal/accounts/tables/columns";
import { index, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { sealed } from "../crypto/columns";
import { chatAccount } from "./accounts";

export const chatOperation = pgTable(
  "chat_operations",
  {
    accountId: text("account_id").notNull(),
    operationId: text("operation_id").notNull(),
    organizationId: organizationId(),
    createdAt: instant("created_at").notNull(),
    record: sealed("record").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.accountId, table.operationId] }),
    index("chat_operations_account_created_idx").on(
      table.accountId,
      table.createdAt
    ),
    index("chat_operations_created_idx").on(table.createdAt),
    sameTenant(
      "chat_operations_account_fk",
      [table.accountId, table.organizationId],
      [chatAccount.id, chatAccount.organizationId]
    ),
  ]
);
