import { HoldStateTag } from "@avazal/schema/calendar/holds";
import { index, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { user } from "../auth/users";
import { instant, oneOf, organizationId, sameTenant } from "../columns";
import { sealed } from "../crypto/columns";
import { mailAccount } from "../mail/accounts";
import { mailDraft } from "../mail/drafts";

export const calendarHold = pgTable(
  "calendar_holds",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    draftId: text("draft_id")
      .notNull()
      .references(() => mailDraft.id, { onDelete: "cascade" }),
    googleCalendarId: text("google_calendar_id").notNull(),
    slotStart: instant("slot_start").notNull(),
    slotEnd: instant("slot_end").notNull(),
    label: sealed("label").notNull(),
    googleEventId: text("google_event_id").notNull(),
    etag: text("etag"),
    state: text("state").$type<HoldStateTag>().notNull(),
    expiresAt: instant("expires_at").notNull(),
    createdAt: instant("created_at").notNull(),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("calendar_holds_draft_slot_idx").on(
      table.draftId,
      table.slotStart
    ),
    index("calendar_holds_state_expiry_idx").on(table.state, table.expiresAt),
    sameTenant(
      "calendar_holds_account_fk",
      [table.accountId, table.organizationId],
      [mailAccount.id, mailAccount.organizationId]
    ),
    index("calendar_holds_account_idx").on(table.accountId),
    oneOf("calendar_holds_state_check", table.state, HoldStateTag.literals),
  ]
);
