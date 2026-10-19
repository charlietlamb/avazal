import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  jsonb,
  pgTable,
  text,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { mailAccount } from "./accounts";
import { instant, organizationId, sameTenant } from "./columns";
import { mailThread } from "./threads";

export const mailMessage = pgTable(
  "mail_messages",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    accountId: text("account_id").notNull(),
    threadId: text("thread_id").notNull(),
    providerMessageId: text("provider_message_id").notNull(),
    fromAddress: text("from_address").notNull(),
    toAddress: text("to_address").notNull(),
    ccAddress: text("cc_address").notNull().default(""),
    headers: jsonb("headers")
      .$type<Record<string, string>>()
      .notNull()
      .default({}),
    providerLabels: text("provider_labels")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    subject: text("subject").notNull(),
    snippet: text("snippet").notNull(),
    internalDate: instant("internal_date").notNull(),
    syncedAt: instant("synced_at").notNull(),
    needsBody: boolean("needs_body").notNull().default(false),
    deliveryReport: boolean("delivery_report").notNull().default(false),
  },
  (table) => [
    sameTenant(
      "mail_messages_account_fk",
      [table.accountId, table.organizationId],
      [mailAccount.id, mailAccount.organizationId]
    ),
    sameTenant(
      "mail_messages_thread_fk",
      [table.threadId, table.accountId],
      [mailThread.id, mailThread.accountId]
    ),
    uniqueIndex("mail_messages_account_provider_idx").on(
      table.accountId,
      table.providerMessageId
    ),
    unique("mail_messages_id_org_key").on(table.id, table.organizationId),
    index("mail_messages_thread_idx").on(table.threadId),
    index("mail_messages_rfc822_id_idx").on(
      table.accountId,
      sql`(${table.headers} ->> 'message-id')`
    ),
    index("mail_messages_needs_body_idx")
      .on(table.accountId)
      .where(sql`${table.needsBody}`),
  ]
);
