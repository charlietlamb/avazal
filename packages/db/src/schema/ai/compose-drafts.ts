import { index, pgTable, text } from "drizzle-orm/pg-core";
import { user } from "../auth/users";
import { instant, organizationId, sameTenant } from "../columns";
import { sealed } from "../crypto/columns";
import { mailAccount } from "../mail/accounts";
import { mailOutbox } from "../mail/outbox";

export const composeDraft = pgTable(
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
