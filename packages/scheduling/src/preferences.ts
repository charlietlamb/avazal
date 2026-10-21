import { Database } from "@avazal/db/client";
import { SchedulingPreferences, TimeZone } from "@avazal/schema/scheduling";
import { Clock, Context, Effect, Layer, Option, Schema } from "effect";
import {
  defaultPreferences,
  fallbackTimeZone,
} from "./domain/default-preferences";
import {
  readStoredPreferences,
  timeZonesQuery,
  writePreferences,
  writeSignInTimeZone,
} from "./preferences-repository";

export class CalendarTimeZone extends Context.Tag(
  "@avazal/scheduling/CalendarTimeZone"
)<
  CalendarTimeZone,
  {
    readonly primary: (
      userId: string
    ) => Effect.Effect<Option.Option<TimeZone>>;
  }
>() {}

export const NoCalendarTimeZone = Layer.succeed(CalendarTimeZone, {
  primary: () => Effect.succeedNone,
});

export interface PreferencesShape {
  readonly get: (
    userId: string,
    browserTimeZone: Option.Option<TimeZone>
  ) => Effect.Effect<SchedulingPreferences>;
  readonly rememberTimeZone: (
    userId: string,
    timeZone: TimeZone
  ) => Effect.Effect<void>;
  readonly timeZone: (userId: string) => Effect.Effect<TimeZone>;
  readonly update: (
    userId: string,
    preferences: SchedulingPreferences
  ) => Effect.Effect<SchedulingPreferences>;
}

export class Preferences extends Context.Tag("@avazal/scheduling/Preferences")<
  Preferences,
  PreferencesShape
>() {}

const decodeStored = Schema.decodeUnknown(SchedulingPreferences);
const decodeZone = Schema.decodeUnknownOption(TimeZone);

export const PreferencesLive = Layer.effect(
  Preferences,
  Effect.gen(function* () {
    const db = yield* Database;
    const calendar = yield* CalendarTimeZone;
    const timeZones = timeZonesQuery(db);
    return Preferences.of({
      get: (userId, browserTimeZone) =>
        Effect.promise(() => readStoredPreferences(db, userId)).pipe(
          Effect.flatMap((row) =>
            row?.preferences
              ? Effect.orDie(decodeStored(row.preferences))
              : Effect.map(calendar.primary(userId), (zone) =>
                  defaultPreferences(
                    fallbackTimeZone(
                      zone,
                      Option.orElse(browserTimeZone, () =>
                        decodeZone(row?.signInTimeZone)
                      )
                    )
                  )
                )
          ),
          Effect.withSpan("Preferences.get"),
          Effect.annotateLogs({ userId })
        ),
      timeZone: (userId) =>
        Effect.promise(() => timeZones.execute({ userId })).pipe(
          Effect.flatMap(([row]) =>
            Option.match(decodeZone(row?.saved), {
              onSome: Effect.succeed,
              onNone: () =>
                Effect.map(calendar.primary(userId), (zone) =>
                  fallbackTimeZone(zone, decodeZone(row?.signedIn))
                ),
            })
          ),
          Effect.withSpan("Preferences.timeZone"),
          Effect.annotateLogs({ userId })
        ),
      update: (userId, preferences) =>
        Clock.currentTimeMillis.pipe(
          Effect.flatMap((now) =>
            Effect.promise(() =>
              writePreferences(db, userId, preferences, new Date(now))
            )
          ),
          Effect.as(preferences),
          Effect.withSpan("Preferences.update"),
          Effect.annotateLogs({ userId })
        ),
      rememberTimeZone: (userId, timeZone) =>
        Effect.promise(() => writeSignInTimeZone(db, userId, timeZone)).pipe(
          Effect.asVoid,
          Effect.withSpan("Preferences.rememberTimeZone"),
          Effect.annotateLogs({ userId })
        ),
    });
  })
);
