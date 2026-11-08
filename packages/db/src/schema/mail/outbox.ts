import { OutboxSource, OutboxStatus } from "@avazal/schema/mail/sending/outbox";
import { sql } from "drizzle-orm";
import { index, integer, pgTable, text } from "drizzle-orm/pg-core";
import { user } from "../auth/users";
import { instant, oneOf, organizationId, sameTenant } from "../columns";
import { sealed } from "../crypto/columns";
import { mailAccount } from "./accounts";

export const mailOutbox = pgTable(
  "mail_outbox",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    source: text("source").$type<typeof OutboxSource.Type>().notNull(),
    sourceId: text("source_id").notNull(),
    message: sealed("message").notNull(),
    acknowledged: text("acknowledged")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    messageId: text("message_id").notNull().unique(),
    status: text("status").$type<typeof OutboxStatus.Type>().notNull(),
    sendAt: instant("send_at").notNull(),
    attempts: integer("attempts").notNull().default(0),
    claimedAt: instant("claimed_at"),
    lastError: sealed("last_error"),
    providerMessageId: text("provider_message_id"),
    providerThreadId: text("provider_thread_id"),
    settledAt: instant("settled_at"),
    createdAt: instant("created_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    sameTenant(
      "mail_outbox_account_fk",
      [table.accountId, table.organizationId],
      [mailAccount.id, mailAccount.organizationId]
    ),
    sameTenant(
      "mail_outbox_owner_fk",
      [table.accountId, table.userId],
      [mailAccount.id, mailAccount.userId]
    ),
    index("mail_outbox_account_idx").on(table.accountId),
    index("mail_outbox_source_idx").on(
      table.source,
      table.sourceId,
      table.createdAt.desc()
    ),
    index("mail_outbox_status_send_at_idx").on(table.status, table.sendAt),
    index("mail_outbox_provider_message_idx")
      .on(table.providerMessageId)
      .where(sql`${table.providerMessageId} is not null`),
    index("mail_outbox_unsettled_idx")
      .on(table.updatedAt)
      .where(sql`${table.settledAt} is null`),
    oneOf("mail_outbox_status_check", table.status, OutboxStatus.literals),
    oneOf("mail_outbox_source_check", table.source, OutboxSource.literals),
  ]
);
