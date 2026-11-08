import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { calendarEvent } from "@avazal/db/schema";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { RateLimited } from "@avazal/schema/providers/errors";
import { it } from "@avazal/testing/effect-test";
import { count, eq } from "drizzle-orm";
import { Duration, Effect, Layer, Option, TestClock } from "effect";
import { CalendarProvider } from "../src/ports/calendar-provider";
import { Calendars } from "../src/repositories/calendars";
import { CalendarSync } from "../src/services/calendar-sync";
import { makeGoogleCalendar } from "../src/services/google-calendar";
import { calendarHarness, connectAccount } from "./calendar-harness";

const EVENTS = 260;
const HOUR_MS = 3_600_000;
const FIRST = Date.parse("2026-04-16T09:00:00Z");

const outage = { laterPages: false };
const hooks: { beforeSyncTokenQuery: Effect.Effect<void> } = {
  beforeSyncTokenQuery: Effect.void,
};

const LaterPagesFail = Layer.effect(
  CalendarProvider,
  Effect.map(makeGoogleCalendar, (google) =>
    CalendarProvider.of({
      ...google,
      events: (accountId, calendarId, query, pageToken) => {
        if (outage.laterPages && Option.isSome(pageToken)) {
          return Effect.fail(
            new RateLimited({ retryAfter: Duration.seconds(30) })
          );
        }
        const listed = google.events(accountId, calendarId, query, pageToken);
        return query._tag === "SyncToken"
          ? Effect.zipRight(hooks.beforeSyncTokenQuery, listed)
          : listed;
      },
    })
  )
);

const stored = (accountId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({ events: count() })
        .from(calendarEvent)
        .where(eq(calendarEvent.accountId, accountId))
    )
  ).pipe(Effect.map(([row]) => row?.events ?? 0));

it.layer(calendarHarness(LaterPagesFail))("calendar cursor", (it) => {
  it.effect(
    "a reset listing that fails on a later page keeps every event",
    () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(Date.parse("2026-04-15T12:00:00Z"));
        const fake = yield* GmailFake;
        for (let i = 0; i < EVENTS; i++) {
          const start = FIRST + i * 2 * HOUR_MS;
          yield* fake.calendar.addEvent(fake.emailAddress, {
            summary: `Event ${i}`,
            start: { dateTime: new Date(start).toISOString() },
            end: { dateTime: new Date(start + HOUR_MS / 2).toISOString() },
          });
        }
        const { accountId } = yield* connectAccount("cal-reset");
        const sync = yield* CalendarSync;
        const calendars = yield* Calendars;
        yield* sync.backfill(accountId);
        expect(yield* stored(accountId)).toBe(EVENTS);

        const [calendar] = yield* calendars.list(accountId);
        if (calendar === undefined) {
          return yield* Effect.dieMessage("calendar not stored");
        }
        yield* calendars.clearCursor(calendar);
        outage.laterPages = true;
        const failed = yield* Effect.either(
          sync.sync(accountId, calendar.googleId, "push")
        );
        outage.laterPages = false;

        expect(failed._tag).toBe("Left");
        expect(yield* stored(accountId)).toBe(EVENTS);
        expect((yield* calendars.list(accountId))[0]?.cursor).toBeUndefined();

        yield* sync.sync(accountId, calendar.googleId, "push");
        expect(yield* stored(accountId)).toBe(EVENTS);
        expect((yield* calendars.list(accountId))[0]?.cursor).toBeDefined();
      })
  );

  it.effect("a sync never writes back a cursor cleared while it ran", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(Date.parse("2026-04-15T12:00:00Z"));
      const fake = yield* GmailFake;
      const { accountId } = yield* connectAccount("cal-cleared");
      const sync = yield* CalendarSync;
      const calendars = yield* Calendars;
      yield* sync.backfill(accountId);
      const [calendar] = yield* calendars.list(accountId);
      if (calendar === undefined) {
        return yield* Effect.dieMessage("calendar not stored");
      }

      yield* fake.calendar.addEvent(fake.emailAddress, {
        summary: "Added while extending",
        start: { dateTime: "2026-04-17T09:00:00Z" },
        end: { dateTime: "2026-04-17T10:00:00Z" },
      });
      hooks.beforeSyncTokenQuery = calendars.clearCursor(calendar);
      yield* sync.sync(accountId, calendar.googleId, "push");
      hooks.beforeSyncTokenQuery = Effect.void;

      expect((yield* calendars.list(accountId))[0]?.cursor).toBeUndefined();
    })
  );
});
