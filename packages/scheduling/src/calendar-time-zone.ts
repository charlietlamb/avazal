import { Database } from "@avazal/db/client";
import { calendarCalendar, mailAccount } from "@avazal/db/schema";
import { TimeZone } from "@avazal/schema/scheduling";
import { and, asc, eq } from "drizzle-orm";
import { Effect, Layer, Option, Schema } from "effect";
import { CalendarTimeZone } from "./preferences";

const decodeZone = Schema.decodeUnknownOption(TimeZone);

export const CalendarTimeZoneLive = Layer.effect(
  CalendarTimeZone,
  Effect.map(Database, (db) =>
    CalendarTimeZone.of({
      primary: (userId) =>
        Effect.promise(() =>
          db
            .select({ timeZone: calendarCalendar.timeZone })
            .from(calendarCalendar)
            .innerJoin(
              mailAccount,
              eq(mailAccount.id, calendarCalendar.accountId)
            )
            .where(
              and(
                eq(mailAccount.userId, userId),
                eq(calendarCalendar.primary, true)
              )
            )
            .orderBy(asc(mailAccount.createdAt))
            .limit(1)
        ).pipe(
          Effect.map(([row]) =>
            Option.flatMap(Option.fromNullable(row?.timeZone), decodeZone)
          ),
          Effect.withSpan("CalendarTimeZone.primary")
        ),
    })
  )
);
