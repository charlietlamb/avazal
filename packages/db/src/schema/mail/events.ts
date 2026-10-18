import { bigint, jsonb, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { mailAccount } from "./accounts";
import { instant, organizationId } from "./columns";

export const mailEvent = pgTable(
  "mail_events",
  {
    accountId: text("account_id")
      .notNull()
      .references(() => mailAccount.id, { onDelete: "cascade" }),
    seq: bigint("seq", { mode: "number" }).notNull(),
    organizationId: organizationId(),
    type: text("type").notNull(),
    payload: jsonb("payload").notNull(),
    createdAt: instant("created_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.accountId, table.seq] })]
);
