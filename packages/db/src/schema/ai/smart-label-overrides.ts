import { LabelOverrideMode } from "@avazal/schema/mail-ai";
import {
  foreignKey,
  index,
  pgTable,
  primaryKey,
  text,
} from "drizzle-orm/pg-core";
import { instant, oneOf, organizationId, sameTenant } from "../columns";
import { lookup, sealed } from "../crypto/columns";
import { mailAccount } from "../mail/accounts";
import { smartLabel } from "./smart-labels";

export const smartLabelOverride = pgTable(
  "smart_label_overrides",
  {
    labelId: text("label_id").notNull(),
    accountId: text("account_id").notNull(),
    organizationId: organizationId(),
    senderEmail: sealed("sender_email").notNull(),
    senderLookup: lookup("sender_lookup").notNull(),
    mode: text("mode").$type<typeof LabelOverrideMode.Type>().notNull(),
    createdAt: instant("created_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.labelId, table.accountId, table.senderLookup],
    }),
    foreignKey({
      name: "smart_label_overrides_label_fk",
      columns: [table.labelId],
      foreignColumns: [smartLabel.id],
    }).onDelete("cascade"),
    sameTenant(
      "smart_label_overrides_account_fk",
      [table.accountId, table.organizationId],
      [mailAccount.id, mailAccount.organizationId]
    ),
    index("smart_label_overrides_account_sender_idx").on(
      table.accountId,
      table.senderLookup
    ),
    oneOf(
      "smart_label_overrides_mode_check",
      table.mode,
      LabelOverrideMode.literals
    ),
  ]
);
