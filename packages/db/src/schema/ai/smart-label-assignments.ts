import {
  foreignKey,
  index,
  pgTable,
  primaryKey,
  real,
  text,
} from "drizzle-orm/pg-core";
import { instant, organizationId, sameTenant } from "../mail/columns";
import { mailMessage } from "../mail/messages";
import { smartLabel } from "./smart-labels";

export const smartLabelAssignment = pgTable(
  "smart_label_assignments",
  {
    messageId: text("message_id").notNull(),
    labelId: text("label_id").notNull(),
    organizationId: organizationId(),
    probability: real("probability").notNull(),
    assignedAt: instant("assigned_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.messageId, table.labelId] }),
    sameTenant(
      "smart_label_assignments_message_fk",
      [table.messageId, table.organizationId],
      [mailMessage.id, mailMessage.organizationId]
    ),
    foreignKey({
      name: "smart_label_assignments_label_fk",
      columns: [table.labelId],
      foreignColumns: [smartLabel.id],
    }).onDelete("cascade"),
    index("smart_label_assignments_label_idx").on(table.labelId),
  ]
);
