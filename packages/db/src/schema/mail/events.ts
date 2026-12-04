import { instant } from "@avazal/accounts/tables/columns";
import type { MailEvent } from "@avazal/schema/mail/events";
import {
  bigint,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
} from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { mailAccount } from "./accounts";

export const mailEvent = pgTable(
  "mail_events",
  {
    accountId: text("account_id").notNull(),
    seq: bigint("seq", { mode: "number" }).notNull(),
    organizationId: organizationId(),
    type: text("type").notNull(),
    payload: jsonb("payload").$type<typeof MailEvent.Encoded>().notNull(),
    createdAt: instant("created_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.accountId, table.seq] }),
    sameTenant(
      "mail_events_account_fk",
      [table.accountId, table.organizationId],
      [mailAccount.id, mailAccount.organizationId]
    ),
    index("mail_events_created_idx").on(table.createdAt),
  ]
);
