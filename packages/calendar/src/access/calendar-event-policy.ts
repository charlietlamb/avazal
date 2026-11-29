import { Database } from "@avazal/db/client";
import { calendarEvent } from "@avazal/db/schema";
import { accountPolicy } from "@avazal/mail/access/account-policy";
import { alias } from "drizzle-orm/pg-core";
import { Effect } from "effect";

export const calendarEventPolicy = Effect.map(Database, (db) =>
  accountPolicy<"CalendarEvent">(
    db,
    alias(calendarEvent, "access_calendar_event")
  )
);
