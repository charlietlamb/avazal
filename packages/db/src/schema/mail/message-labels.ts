import { index, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { organizationId } from "./columns";
import { mailLabel } from "./labels";
import { mailMessage } from "./messages";

export const mailMessageLabel = pgTable(
  "mail_message_labels",
  {
    messageId: text("message_id")
      .notNull()
      .references(() => mailMessage.id, { onDelete: "cascade" }),
    labelId: text("label_id")
      .notNull()
      .references(() => mailLabel.id, { onDelete: "cascade" }),
    organizationId: organizationId(),
  },
  (table) => [
    primaryKey({ columns: [table.messageId, table.labelId] }),
    index("mail_message_labels_label_idx").on(table.labelId),
  ]
);
