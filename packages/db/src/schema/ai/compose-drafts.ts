import { sql } from "drizzle-orm";
import { index, jsonb, pgTable, text } from "drizzle-orm/pg-core";
import { user } from "../auth/users";
import { mailAccount } from "../mail/accounts";
import { instant, organizationId, sameTenant } from "../mail/columns";
import { mailOutbox } from "../mail/outbox";

const addressList = (name: string) =>
  text(name).array().notNull().default(sql`'{}'::text[]`);

export const composeDraft = pgTable(
  "mail_compose_drafts",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    to: addressList("to_addresses"),
    cc: addressList("cc_addresses"),
    bcc: addressList("bcc_addresses"),
    subject: text("subject").notNull().default(""),
    body: text("body").notNull().default(""),
    fromAddress: text("from_address"),
    attachments: jsonb("attachments").notNull().default(sql`'[]'::jsonb`),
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
  ]
);
