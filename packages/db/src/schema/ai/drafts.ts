import {
  integer,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { mailAccount } from "../mail/accounts";
import { instant, organizationId, sameTenant } from "../mail/columns";
import { mailMessage } from "../mail/messages";
import { mailThread } from "../mail/threads";

export const mailDraft = pgTable(
  "mail_drafts",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    accountId: text("account_id").notNull(),
    threadId: text("thread_id").notNull(),
    messageId: text("message_id").notNull(),
    status: jsonb("status").notNull(),
    statusTag: text("status_tag").notNull(),
    editedBody: text("edited_body"),
    model: text("model").notNull(),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    generatedAt: instant("generated_at").notNull().defaultNow(),
    regenerationFailedAt: instant("regeneration_failed_at"),
    sendClaimedAt: instant("send_claimed_at"),
    createdAt: instant("created_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("mail_drafts_thread_idx").on(table.threadId),
    sameTenant(
      "mail_drafts_account_fk",
      [table.accountId, table.organizationId],
      [mailAccount.id, mailAccount.organizationId]
    ),
    sameTenant(
      "mail_drafts_thread_fk",
      [table.threadId, table.accountId],
      [mailThread.id, mailThread.accountId]
    ),
    sameTenant(
      "mail_drafts_message_fk",
      [table.messageId, table.organizationId],
      [mailMessage.id, mailMessage.organizationId]
    ),
  ]
);
