import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { calendarEvent } from "@avazal/db/schema";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { it } from "@avazal/testing/effect-test";
import { count, eq } from "drizzle-orm";
import { Effect, TestClock } from "effect";
import { CalendarSync } from "../src/services/calendar-sync";
import { CalendarHarness, connectAccount } from "./calendar-harness";

const EVENTS = 2000;
const BUDGET_MS = 10_000;
const HOUR_MS = 3_600_000;
const FIRST = Date.parse("2026-03-20T09:00:00Z");

it.layer(CalendarHarness)("calendar first sync", (it) => {
  it.effect(`stores ${EVENTS} events inside ${BUDGET_MS}ms`, () =>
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
      const { accountId } = yield* connectAccount("cal-perf");

      const started = performance.now();
      yield* (yield* CalendarSync).backfill(accountId);
      const elapsedMs = Math.round(performance.now() - started);

      const db = yield* Database;
      const [stored] = yield* Effect.promise(() =>
        db
          .select({ events: count() })
          .from(calendarEvent)
          .where(eq(calendarEvent.accountId, accountId))
      );
      yield* Effect.logInfo("calendar first sync").pipe(
        Effect.annotateLogs({ events: stored?.events, elapsedMs })
      );
      expect(stored?.events).toBe(EVENTS);
      expect(elapsedMs).toBeLessThan(BUDGET_MS);
    })
  );
});
