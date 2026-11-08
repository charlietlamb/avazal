import { expect } from "bun:test";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer, TestClock } from "effect";
import {
  CalendarReads,
  CalendarReadsLive,
} from "../src/services/calendar-reads";
import { CalendarSync } from "../src/services/calendar-sync";
import { CalendarHarness, connectAccount, enqueued } from "./calendar-harness";

it.layer(CalendarReadsLive.pipe(Layer.provideMerge(CalendarHarness)))(
  "calendar reads",
  (it) => {
    it.effect("turning a calendar back on syncs it and watches it", () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(Date.parse("2026-04-15T12:00:00Z"));
        const fake = yield* GmailFake;
        yield* fake.calendar.addCalendar({
          id: "team",
          summary: "Team",
          timeZone: "UTC",
        });
        const { accountId, organizationId, userId } =
          yield* connectAccount("cal-reads");
        yield* (yield* CalendarSync).backfill(accountId);
        const reads = yield* CalendarReads;
        const viewer = { organizationId, userId };
        const all = yield* reads.calendars(viewer);
        const team = all.find(({ googleId }) => googleId === "team");
        const others = all.filter(({ googleId }) => googleId !== "team");
        yield* reads.select(
          viewer,
          others.map(({ id }) => id)
        );
        enqueued.length = 0;

        yield* reads.select(
          viewer,
          all.map(({ id }) => id)
        );

        expect(team).toBeDefined();
        expect(enqueued).toEqual([
          { _tag: "CalendarSync", accountId, calendarId: "team" },
          { _tag: "RenewCalendarWatch", accountId, calendarId: "team" },
        ]);
      })
    );
  }
);
