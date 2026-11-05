import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  pgTable,
  text,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { instant, organizationId, sameTenant } from "../columns";
import { lookup, sealed, searchTerms } from "../crypto/columns";
import { mailAccount } from "./accounts";
import { mailThread } from "./threads";

export const mailMessage = pgTable(
  "mail_messages",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    accountId: text("account_id").notNull(),
    threadId: text("thread_id").notNull(),
    providerMessageId: text("provider_message_id").notNull(),
    fromAddress: sealed("from_address").notNull(),
    toAddress: sealed("to_address").notNull(),
    ccAddress: sealed("cc_address").notNull(),
    headers: sealed("headers").notNull(),
    fromLookup: lookup("from_lookup").notNull(),
    rfc822Lookup: lookup("rfc822_lookup"),
    searchTerms: searchTerms(),
    autoSubmitted: boolean("auto_submitted").notNull().default(false),
    providerLabels: text("provider_labels")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    subject: sealed("subject").notNull(),
    snippet: sealed("snippet").notNull(),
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
    index("mail_messages_thread_date_idx").on(
      table.threadId,
      table.internalDate.desc()
    ),
    index("mail_messages_account_date_idx").on(
      table.accountId,
      table.internalDate.desc()
    ),
    index("mail_messages_ready_sweep_idx")
      .on(table.internalDate.desc())
      .where(sql`NOT ${table.needsBody}`),
    index("mail_messages_rfc822_lookup_idx").on(
      table.accountId,
      table.rfc822Lookup
    ),
    index("mail_messages_from_lookup_idx").on(
      table.accountId,
      table.fromLookup
    ),
    index("mail_messages_search_terms_idx").using("gin", table.searchTerms),
    index("mail_messages_needs_body_idx")
      .on(table.accountId)
      .where(sql`${table.needsBody}`),
  ]
);
