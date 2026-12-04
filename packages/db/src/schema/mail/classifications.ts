import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { ClassificationSource, Tab } from "@avazal/schema/mail/ai";
import { pgTable, real, text } from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { mailMessage } from "./messages";

export const mailClassification = pgTable(
  "mail_classifications",
  {
    messageId: text("message_id").primaryKey(),
    organizationId: organizationId(),
    tab: text("tab").$type<typeof Tab.Type>().notNull(),
    source: text("source").$type<typeof ClassificationSource.Type>().notNull(),
    fromPerson: real("from_person"),
    needsReply: real("needs_reply"),
    model: text("model"),
  },
  (table) => [
    sameTenant(
      "mail_classifications_message_fk",
      [table.messageId, table.organizationId],
      [mailMessage.id, mailMessage.organizationId]
    ),
    oneOf("mail_classifications_tab_check", table.tab, Tab.literals),
    oneOf(
      "mail_classifications_source_check",
      table.source,
      ClassificationSource.literals
    ),
  ]
);

export const mailClassifySweep = pgTable(
  "mail_classify_sweeps",
  {
    messageId: text("message_id").primaryKey(),
    organizationId: organizationId(),
    sweptAt: instant("swept_at").notNull(),
  },
  (table) => [
    sameTenant(
      "mail_classify_sweeps_message_fk",
      [table.messageId, table.organizationId],
      [mailMessage.id, mailMessage.organizationId]
    ),
  ]
);
