import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { sql } from "drizzle-orm";
import { check, jsonb, primaryKey, text } from "drizzle-orm/pg-core";
import { type NotePicks, Sensitivity } from "../../inbox/sensitivity";
import { NOTE_MAX } from "../../schema/inbox-settings";
import { orgId } from "../columns";
import { ledger } from "../ledger-schema";

export const inboxSettings = ledger.table(
  "inbox_settings",
  {
    orgId: orgId(),
    personId: text("person_id").notNull(),
    sensitivity: text("sensitivity").notNull(),
    note: text("note").notNull(),
    picks: jsonb("picks").$type<NotePicks>().notNull(),
    slackDmsAt: instant("slack_dms_at"),
    slackDmsOffAt: instant("slack_dms_off_at"),
    quietUntil: instant("quiet_until"),
    digestedAt: instant("digested_at"),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.personId] }),
    oneOf(
      "inbox_settings_sensitivity_check",
      table.sensitivity,
      Sensitivity.literals
    ),
    check(
      "inbox_settings_note_check",
      sql`char_length(${table.note}) <= ${sql.raw(String(NOTE_MAX))}`
    ),
  ]
);
