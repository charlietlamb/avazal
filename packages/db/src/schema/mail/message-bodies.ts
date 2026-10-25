import { pgTable, smallint, text } from "drizzle-orm/pg-core";
import { sealed } from "../crypto/columns";
import { instant, organizationId, sameTenant } from "./columns";
import { mailMessage } from "./messages";

export const mailMessageBody = pgTable(
  "mail_message_bodies",
  {
    messageId: text("message_id").primaryKey(),
    organizationId: organizationId(),
    sealedText: sealed("sealed_text").notNull(),
    sealedHtml: sealed("sealed_html"),
    attachments: sealed("attachments").notNull(),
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
