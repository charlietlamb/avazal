import { pgTable, text } from "drizzle-orm/pg-core";
import { instant, organizationId } from "./columns";
import { mailMessage } from "./messages";

export const mailMessageBody = pgTable("mail_message_bodies", {
  messageId: text("message_id")
    .primaryKey()
    .references(() => mailMessage.id, { onDelete: "cascade" }),
  organizationId: organizationId(),
  sealedText: text("sealed_text").notNull(),
  sealedHtml: text("sealed_html"),
  fetchedAt: instant("fetched_at").notNull(),
});
