import { describe, expect, test } from "bun:test";
import {
  nextSlot,
  previousSlot,
} from "@avazal/schema/ambient/triggers/schedule-slots";
import { ScheduleWhen } from "@avazal/schema/ambient/triggers/trigger";
import { Weekday } from "@avazal/schema/calendar/scheduling";
import { assertProperty, propertyTimeout } from "@avazal/testing/property/runs";
import {
  DST_TRANSITIONS_2026,
  instant2026,
  instantNearTransition,
  localTime,
  unknownZone,
  weekdays,
  zone,
} from "@avazal/testing/property/zones";
import {
  scheduleZone,
  sendAt,
  spreadSeconds,
} from "@avazal/triggers/schedules/schedule";
import {
  DateTime,
  Duration,
  Effect,
  Either,
  FastCheck,
  Logger,
  LogLevel,
  Schema,
} from "effect";

const LOOKBACK = Duration.toMillis(Duration.hours(3));

const decodeWhen = Schema.decodeUnknownSync(ScheduleWhen);

const minutesOf = (at: string) => {
  const [hours = 0, minutes = 0] = at.split(":").map(Number);
  return hours * 60 + minutes;
};

const localOf = (date: Date, timeZone: DateTime.TimeZone) =>
  DateTime.unsafeMakeZoned(date, { timeZone });

describe("nextSlot properties", () => {
  test(
    "SC-01: the next slot is after `after`, on a listed day, at `at` or the DST-shifted time",
    () => {
      assertProperty(
        FastCheck.property(
          weekdays,
          localTime,
          zone,
          FastCheck.oneof(instantNearTransition, instant2026),
          (days, at, name, after) => {
            const when = decodeWhen({
              _tag: "Schedule",
              days: days.map((day) => Weekday.literals[day]),
              at,
            });
            const timeZone = DateTime.zoneUnsafeMakeNamed(name);
            const slot = Either.getOrThrow(nextSlot(when, timeZone, after));
            const local = localOf(slot, timeZone);
            const parts = DateTime.toParts(local);
            const shift =
              DateTime.zonedOffset(local) -
              DateTime.zonedOffset(
                localOf(new Date(slot.getTime() - LOOKBACK), timeZone)
              );
            const lateBy =
              (parts.hours * 60 + parts.minutes - minutesOf(at)) * 60_000;

            expect(slot.getTime()).toBeGreaterThan(after.getTime());
            expect(days).toContain(parts.weekDay);
            expect(lateBy === 0 || (lateBy > 0 && lateBy <= shift)).toBe(true);
          }
        )
      );
    },
    propertyTimeout(1)
  );
});

const justAfterTransition = FastCheck.tuple(
  FastCheck.constantFrom(...DST_TRANSITIONS_2026),
  FastCheck.integer({ min: 0, max: 120 })
).map(
  ([transition, minutes]) => new Date(Date.parse(transition) + minutes * 60_000)
);

const FALL_BACKS = [
  { name: "America/New_York", at: "2026-11-01T06:00:00Z", minutes: 60 },
  { name: "Europe/London", at: "2026-10-25T01:00:00Z", minutes: 60 },
  { name: "Europe/London", at: "2028-10-29T01:00:00Z", minutes: 60 },
  { name: "Europe/Berlin", at: "2026-10-25T01:00:00Z", minutes: 60 },
  { name: "Australia/Sydney", at: "2026-04-04T16:00:00Z", minutes: 60 },
  { name: "Australia/Lord_Howe", at: "2026-04-04T15:00:00Z", minutes: 30 },
  { name: "Antarctica/Troll", at: "2026-10-25T01:00:00Z", minutes: 120 },
] as const;

const wallClock = (date: Date, timeZone: DateTime.TimeZone) => {
  const { hours, minutes } = DateTime.toParts(localOf(date, timeZone));
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
};

const insideRepeatedHour = FastCheck.constantFrom(...FALL_BACKS).chain(
  ({ name, at, minutes }) =>
    FastCheck.record({
      name: FastCheck.constant(name),
      into: FastCheck.integer({ min: 0, max: minutes - 1 }),
      ahead: FastCheck.integer({ min: 0, max: minutes - 1 }),
    }).map(({ into, ahead }) => {
      const after = new Date(Date.parse(at) + into * 60_000);
      const timeZone = DateTime.zoneUnsafeMakeNamed(name);
      const clock = wallClock(
        new Date(after.getTime() + ahead * 60_000),
        timeZone
      );
      return { name, after, at: clock };
    })
);

describe("nextSlot inside a fall-back overlap", () => {
  test(
    "SC-01: asked from the repeated hour, the slot is still in the future",
    () => {
      assertProperty(
        FastCheck.property(insideRepeatedHour, ({ name, after, at }) => {
          const when = decodeWhen({
            _tag: "Schedule",
            days: Weekday.literals,
            at,
          });
          const timeZone = DateTime.zoneUnsafeMakeNamed(name);
          const slot = Either.getOrThrow(nextSlot(when, timeZone, after));
          expect(slot.getTime()).toBeGreaterThan(after.getTime());
        })
      );
    },
    propertyTimeout(1)
  );
});

describe("previousSlot properties", () => {
  test(
    "the previous slot is before `before`, and the next slot after it is not",
    () => {
      assertProperty(
        FastCheck.property(
          weekdays,
          localTime,
          zone,
          FastCheck.oneof(
            instantNearTransition,
            justAfterTransition,
            instant2026
          ),
          (days, at, name, before) => {
            const when = decodeWhen({
              _tag: "Schedule",
              days: days.map((day) => Weekday.literals[day]),
              at,
            });
            const timeZone = DateTime.zoneUnsafeMakeNamed(name);
            const previous = Either.getOrThrow(
              previousSlot(when, timeZone, before)
            );
            const following = Either.getOrThrow(
              nextSlot(when, timeZone, previous)
            );
            expect(previous.getTime()).toBeLessThan(before.getTime());
            expect(following.getTime()).toBeGreaterThanOrEqual(
              before.getTime()
            );
          }
        )
      );
    },
    propertyTimeout(1)
  );
});

describe("scheduleZone properties", () => {
  test("SC-07: an unknown zone is UTC, a known zone is itself", () => {
    assertProperty(
      FastCheck.property(
        FastCheck.oneof(
          unknownZone.map((name) => ({ name, expected: "UTC" })),
          zone.map((name) => ({ name, expected: name }))
        ),
        ({ name, expected }) => {
          const resolved = Effect.runSync(
            scheduleZone(name).pipe(Logger.withMinimumLogLevel(LogLevel.None))
          );
          expect(DateTime.zoneToString(resolved)).toBe(expected);
        }
      )
    );
  });
});

describe("spreadSeconds properties", () => {
  test("SC-15: a whole second in [0, 60), the same on every retry", () => {
    assertProperty(
      FastCheck.property(FastCheck.string(), (triggerId) => {
        const seconds = spreadSeconds(triggerId);
        expect(Number.isInteger(seconds)).toBe(true);
        expect(seconds).toBeGreaterThanOrEqual(0);
        expect(seconds).toBeLessThan(60);
        expect(spreadSeconds(triggerId)).toBe(seconds);
      })
    );
  });

  test("SC-15: a fire is sent 0 to 59 whole seconds after its slot, the same on every retry", () => {
    assertProperty(
      FastCheck.property(
        FastCheck.string(),
        FastCheck.date({
          min: new Date("2000-01-01T00:00:00Z"),
          max: new Date("2100-01-01T00:00:00Z"),
          noInvalidDate: true,
        }),
        (triggerId, slot) => {
          const offset = sendAt(triggerId, slot) - slot.getTime();
          expect(offset % 1000).toBe(0);
          expect(offset).toBeGreaterThanOrEqual(0);
          expect(offset).toBeLessThanOrEqual(59_000);
          expect(sendAt(triggerId, new Date(slot))).toBe(
            sendAt(triggerId, slot)
          );
        }
      )
    );
  });
});
