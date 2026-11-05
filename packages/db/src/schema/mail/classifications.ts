import {
  ClassificationSource,
  type LabelProbability,
  StoredTab,
} from "@avazal/schema/mail-ai";
import { jsonb, pgTable, real, text } from "drizzle-orm/pg-core";
import { oneOf, organizationId, sameTenant } from "../columns";
import { mailMessage } from "./messages";

export const mailClassification = pgTable(
  "mail_classifications",
  {
    messageId: text("message_id").primaryKey(),
    organizationId: organizationId(),
    tab: text("tab").$type<typeof StoredTab.Type>().notNull(),
    source: text("source").$type<typeof ClassificationSource.Type>().notNull(),
    fromPerson: real("from_person"),
    needsReply: real("needs_reply"),
    labels: jsonb("labels")
      .$type<readonly (typeof LabelProbability.Encoded)[]>()
      .notNull()
      .default([]),
    model: text("model"),
  },
  (table) => [
    sameTenant(
      "mail_classifications_message_fk",
      [table.messageId, table.organizationId],
      [mailMessage.id, mailMessage.organizationId]
    ),
    oneOf("mail_classifications_tab_check", table.tab, StoredTab.literals),
    oneOf(
      "mail_classifications_source_check",
      table.source,
      ClassificationSource.literals
    ),
  ]
);
