import { instant } from "@avazal/accounts/tables/columns";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  pgTable,
  text,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { sealed } from "../crypto/columns";
import { mailAccount } from "../mail/accounts";

export const calendarCalendar = pgTable(
  "calendar_calendars",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    accountId: text("account_id").notNull(),
    googleId: text("google_id").notNull(),
    summary: sealed("summary").notNull(),
    primary: boolean("primary").notNull().default(false),
    selected: boolean("selected").notNull().default(true),
    color: text("color"),
    timeZone: text("time_zone").notNull(),
    channelId: text("channel_id"),
    channelResourceId: text("channel_resource_id"),
    channelTokenHash: text("channel_token_hash"),
    watchExpiresAt: instant("watch_expires_at"),
    syncToken: text("sync_token"),
    syncWindowStart: instant("sync_window_start"),
    syncWindowEnd: instant("sync_window_end"),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    sameTenant(
      "calendar_calendars_account_fk",
      [table.accountId, table.organizationId],
      [mailAccount.id, mailAccount.organizationId]
    ),
    uniqueIndex("calendar_calendars_channel_idx").on(table.channelId),
    unique("calendar_calendars_account_google_key").on(
      table.accountId,
      table.googleId
    ),
    check(
      "calendar_calendars_sync_cursor_check",
      sql`num_nonnulls(${table.syncToken}, ${table.syncWindowStart}, ${table.syncWindowEnd}) in (0, 3)`
    ),
  ]
);
