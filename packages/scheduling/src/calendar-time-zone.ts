import { Database } from "@avazal/db/client";
import { TimeZone } from "@avazal/schema/calendar/scheduling";
import { Array as Arr, Effect, Layer, Option, Schema } from "effect";
import { CalendarTimeZone } from "./preferences";
import { readPrimaryTimeZone } from "./repositories/calendar-time-zone";

const decodeZone = Schema.decodeUnknownOption(TimeZone);

export const CalendarTimeZoneLive = Layer.effect(
  CalendarTimeZone,
  Effect.map(Database, (db) =>
    CalendarTimeZone.of({
      primary: (userId) =>
        Effect.promise(() => readPrimaryTimeZone(db, userId)).pipe(
          Effect.map((rows) =>
            Option.flatMap(Arr.head(rows), ({ timeZone }) =>
              decodeZone(timeZone)
            )
          ),
          Effect.withSpan("CalendarTimeZone.primary")
        ),
    })
  )
);
