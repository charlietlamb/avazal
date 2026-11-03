import { index, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { instant, organizationId, sameTenant } from "../columns";
import { lookup, sealed } from "../crypto/columns";
import { mailAccount } from "./accounts";
import { mailMessage } from "./messages";
import { mailOutbox } from "./outbox";

export const mailDeliveryFailure = pgTable(
  "mail_delivery_failures",
  {
    reportMessageId: text("report_message_id").notNull(),
    recipient: sealed("recipient").notNull(),
    recipientLookup: lookup("recipient_lookup").notNull(),
    accountId: text("account_id").notNull(),
    organizationId: organizationId(),
    outboxId: text("outbox_id").references(() => mailOutbox.id, {
      onDelete: "set null",
    }),
    sentMessageId: text("sent_message_id").references(() => mailMessage.id, {
      onDelete: "set null",
    }),
    statusCode: text("status_code").notNull(),
    class: text("class").notNull(),
    receiver: text("receiver").notNull(),
    diagnostic: sealed("diagnostic"),
    reportedAt: instant("reported_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.reportMessageId, table.recipientLookup] }),
    sameTenant(
      "mail_delivery_failures_account_fk",
      [table.accountId, table.organizationId],
      [mailAccount.id, mailAccount.organizationId]
    ),
    index("mail_delivery_failures_account_reported_idx").on(
      table.accountId,
      table.reportedAt
    ),
    index("mail_delivery_failures_sent_message_idx").on(table.sentMessageId),
    index("mail_delivery_failures_outbox_idx").on(table.outboxId),
  ]
);
