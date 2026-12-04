import { instant } from "@avazal/accounts/tables/columns";
import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  index,
  integer,
  pgTable,
  text,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { sealed } from "../crypto/columns";
import { mailAccount } from "./accounts";
import { mailMessage } from "./messages";

export const mailThread = pgTable(
  "mail_threads",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    accountId: text("account_id").notNull(),
    providerThreadId: text("provider_thread_id").notNull(),
    subject: sealed("subject").notNull(),
    snippet: sealed("snippet").notNull(),
    lastMessageAt: instant("last_message_at").notNull(),
    archivedAt: instant("archived_at"),
    inInbox: boolean("in_inbox").notNull().default(false),
    hasUnread: boolean("has_unread").notNull().default(false),
    messageCount: integer("message_count").notNull().default(0),
    latestMessageId: text("latest_message_id").references(
      (): AnyPgColumn => mailMessage.id,
      { onDelete: "set null" }
    ),
    latestInboundMessageId: text("latest_inbound_message_id").references(
      (): AnyPgColumn => mailMessage.id,
      { onDelete: "set null" }
    ),
  },
  (table) => [
    sameTenant(
      "mail_threads_account_fk",
      [table.accountId, table.organizationId],
      [mailAccount.id, mailAccount.organizationId]
    ),
    uniqueIndex("mail_threads_account_provider_idx").on(
      table.accountId,
      table.providerThreadId
    ),
    unique("mail_threads_id_account_key").on(table.id, table.accountId),
    unique("mail_threads_id_org_key").on(table.id, table.organizationId),
    index("mail_threads_account_last_message_idx").on(
      table.accountId,
      table.lastMessageAt.desc()
    ),
    index("mail_threads_inbox_idx")
      .on(table.accountId, table.lastMessageAt.desc())
      .where(sql`${table.inInbox}`),
  ]
);
