import { index, jsonb, pgTable, real, text } from "drizzle-orm/pg-core";
import { instant, organizationId, sameTenant } from "../mail/columns";
import { mailMessage } from "../mail/messages";

export const mailClassification = pgTable(
  "mail_classifications",
  {
    messageId: text("message_id").primaryKey(),
    organizationId: organizationId(),
    accountId: text("account_id").notNull(),
    threadId: text("thread_id").notNull(),
    tab: text("tab").notNull(),
    source: text("source").notNull(),
    fromPerson: real("from_person"),
    needsReply: real("needs_reply"),
    labels: jsonb("labels").notNull().default([]),
    model: text("model"),
    classifiedAt: instant("classified_at").notNull(),
  },
  (table) => [
    sameTenant(
      "mail_classifications_message_fk",
      [table.messageId, table.organizationId],
      [mailMessage.id, mailMessage.organizationId]
    ),
    index("mail_classifications_thread_idx").on(table.threadId),
  ]
);
