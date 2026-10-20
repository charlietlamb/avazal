import { sql } from "drizzle-orm";
import { jsonb, pgTable, smallint, text } from "drizzle-orm/pg-core";
import { instant, organizationId, sameTenant } from "./columns";
import { mailMessage } from "./messages";

export const mailMessageBody = pgTable(
  "mail_message_bodies",
  {
    messageId: text("message_id").primaryKey(),
    organizationId: organizationId(),
    sealedText: text("sealed_text").notNull(),
    sealedHtml: text("sealed_html"),
    attachments: jsonb("attachments").notNull().default(sql`'[]'::jsonb`),
    format: smallint("format").notNull().default(1),
    fetchedAt: instant("fetched_at").notNull(),
  },
  (table) => [
    sameTenant(
      "mail_message_bodies_message_fk",
      [table.messageId, table.organizationId],
      [mailMessage.id, mailMessage.organizationId]
    ),
  ]
);
