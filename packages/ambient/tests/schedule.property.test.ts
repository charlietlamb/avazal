import { describe, expect, test } from "bun:test";
import type { ScheduleWhen } from "@avazal/schema/ambient/triggers/trigger";
import { Weekday } from "@avazal/schema/calendar/scheduling";
import { DateTime, Duration, Either, FastCheck } from "effect";
import {
  dayIndex,
  nextSlot,
  spreadSeconds,
} from "../src/domain/triggers/schedule";

const ZONES = [
  "UTC",
  "America/New_York",
  "America/Los_Angeles",
  "America/Sao_Paulo",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Kathmandu",
  "Asia/Kolkata",
  "Asia/Tokyo",
  "Australia/Lord_Howe",
  "Australia/Adelaide",
  "Pacific/Chatham",
  "Antarctica/Troll",
] as const;

const LOOKBACK = Duration.toMillis(Duration.hours(3));

const pad = (value: number) => String(value).padStart(2, "0");

const scheduleArbitrary = FastCheck.record({
  days: FastCheck.tuple(
    FastCheck.constantFrom(...Weekday.literals),
    FastCheck.subarray([...Weekday.literals])
  ).map(([first, rest]): readonly [Weekday, ...Weekday[]] => [first, ...rest]),
  hours: FastCheck.integer({ min: 0, max: 23 }),
  minutes: FastCheck.integer({ min: 0, max: 59 }),
  zone: FastCheck.constantFrom(...ZONES),
  after: FastCheck.date({
    min: new Date("2020-01-01T00:00:00Z"),
    max: new Date("2035-12-31T00:00:00Z"),
    noInvalidDate: true,
  }),
});

const localOf = (date: Date, zone: DateTime.TimeZone) =>
  DateTime.unsafeMakeZoned(date, { timeZone: zone });

describe("nextSlot properties", () => {
  test("SC-01: the next slot is after `after`, on a listed day, at `at` or the DST-shifted time", () => {
    FastCheck.assert(
      FastCheck.property(
        scheduleArbitrary,
        ({ days, hours, minutes, zone, after }) => {
          const when: ScheduleWhen = {
            _tag: "Schedule",
            days,
            at: `${pad(hours)}:${pad(minutes)}`,
            reads: [],
          };
          const timeZone = DateTime.zoneUnsafeMakeNamed(zone);
          const slot = Either.getOrThrow(nextSlot(when, timeZone, after));
          const local = localOf(slot, timeZone);
          const parts = DateTime.toParts(local);
          const shift =
            DateTime.zonedOffset(local) -
            DateTime.zonedOffset(
              localOf(new Date(slot.getTime() - LOOKBACK), timeZone)
            );
          const lateBy =
            (parts.hours * 60 + parts.minutes - (hours * 60 + minutes)) *
            60_000;

          expect(slot.getTime()).toBeGreaterThan(after.getTime());
          expect(days.map(dayIndex)).toContain(parts.weekDay);
          expect(lateBy === 0 || (lateBy > 0 && lateBy <= shift)).toBe(true);
        }
      )
    );
  });
});

describe("spreadSeconds properties", () => {
  test("SC-15: a whole second in [0, 60), the same on every retry", () => {
    FastCheck.assert(
      FastCheck.property(FastCheck.string(), (triggerId) => {
        const seconds = spreadSeconds(triggerId);
        expect(Number.isInteger(seconds)).toBe(true);
        expect(seconds).toBeGreaterThanOrEqual(0);
        expect(seconds).toBeLessThan(60);
        expect(spreadSeconds(triggerId)).toBe(seconds);
      })
    );
  });
});
