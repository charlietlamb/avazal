import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { user } from "@avazal/accounts/tables/users";
import { DraftStatusTag } from "@avazal/schema/mail/ai";
import {
  boolean,
  index,
  pgTable,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { sealed } from "../crypto/columns";
import { mailAccount } from "./accounts";
import { mailMessage } from "./messages";
import { mailOutbox } from "./outbox";
import { mailThread } from "./threads";

export const mailDraft = pgTable(
  "mail_drafts",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    accountId: text("account_id").notNull(),
    threadId: text("thread_id").notNull(),
    messageId: text("message_id").notNull(),
    status: sealed("status").notNull(),
    statusTag: text("status_tag").notNull(),
    editedBody: sealed("edited_body"),
    attachments: sealed("attachments").notNull(),
    recipients: sealed("recipients"),
    proposedSlots: sealed("proposed_slots"),
    acceptance: sealed("acceptance"),
    model: text("model").notNull(),
    generatedAt: instant("generated_at").notNull(),
    regenerationFailedAt: instant("regeneration_failed_at"),
    outboxId: text("outbox_id").references(() => mailOutbox.id, {
      onDelete: "set null",
    }),
    sendEdited: boolean("send_edited").notNull().default(false),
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
    oneOf(
      "mail_drafts_status_tag_check",
      table.statusTag,
      DraftStatusTag.literals
    ),
    index("mail_drafts_account_idx").on(table.accountId),
    index("mail_drafts_message_idx").on(table.messageId),
    index("mail_drafts_outbox_idx").on(table.outboxId),
  ]
);

export const mailComposeDraft = pgTable(
  "mail_compose_drafts",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    to: sealed("to_addresses").notNull(),
    cc: sealed("cc_addresses").notNull(),
    bcc: sealed("bcc_addresses").notNull(),
    subject: sealed("subject").notNull(),
    body: sealed("body").notNull(),
    fromAddress: sealed("from_address"),
    attachments: sealed("attachments").notNull(),
    outboxId: text("outbox_id").references(() => mailOutbox.id, {
      onDelete: "set null",
    }),
    createdAt: instant("created_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    sameTenant(
      "mail_compose_drafts_account_fk",
      [table.accountId, table.organizationId],
      [mailAccount.id, mailAccount.organizationId]
    ),
    sameTenant(
      "mail_compose_drafts_owner_fk",
      [table.accountId, table.userId],
      [mailAccount.id, mailAccount.userId]
    ),
    index("mail_compose_drafts_owner_idx").on(
      table.userId,
      table.organizationId,
      table.updatedAt.desc()
    ),
    index("mail_compose_drafts_account_idx").on(table.accountId),
    index("mail_compose_drafts_outbox_idx").on(table.outboxId),
  ]
);
