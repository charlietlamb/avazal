import { index, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { mailLabel } from "./labels";
import { mailMessage } from "./messages";

export const mailMessageLabel = pgTable(
  "mail_message_labels",
  {
    messageId: text("message_id").notNull(),
    labelId: text("label_id").notNull(),
    organizationId: organizationId(),
  },
  (table) => [
    primaryKey({ columns: [table.messageId, table.labelId] }),
    sameTenant(
      "mail_message_labels_message_fk",
      [table.messageId, table.organizationId],
      [mailMessage.id, mailMessage.organizationId]
    ),
    sameTenant(
      "mail_message_labels_label_fk",
      [table.labelId, table.organizationId],
      [mailLabel.id, mailLabel.organizationId]
    ),
    index("mail_message_labels_label_idx").on(table.labelId),
  ]
);
