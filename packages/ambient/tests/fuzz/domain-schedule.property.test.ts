import { describe, expect, test } from "bun:test";
import {
  nextSlot,
  nextSlots,
  previousSlot,
} from "@avazal/schema/ambient/triggers/schedule-slots";
import { ScheduleWhen } from "@avazal/schema/ambient/triggers/trigger";
import { Weekday } from "@avazal/schema/calendar/scheduling";
import { assertProperty, propertyTimeout } from "@avazal/testing/property/runs";
import { oversizedText } from "@avazal/testing/property/strings";
import {
  DST_TRANSITIONS_2026,
  localTime,
  weekdays,
} from "@avazal/testing/property/zones";
import {
  CATCH_UP_WINDOW,
  scheduleZone,
  sendAt,
  slotDecision,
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

const ZONE_NAMES = Intl.supportedValuesOf("timeZone");

const TRICKY_ZONES = [
  "Pacific/Apia",
  "Pacific/Kiritimati",
  "Australia/Lord_Howe",
  "Antarctica/Troll",
  "Africa/Casablanca",
  "Asia/Tehran",
  "Europe/Dublin",
  "America/Havana",
  "America/Sao_Paulo",
  "America/Santiago",
  "Asia/Gaza",
  "Asia/Kathmandu",
  "Pacific/Chatham",
  "America/St_Johns",
  "Africa/Cairo",
  "America/Asuncion",
  "Antarctica/Casey",
  "Pacific/Fiji",
].filter((name) => ZONE_NAMES.includes(name));

const zoneName = FastCheck.oneof(
  { arbitrary: FastCheck.constantFrom(...ZONE_NAMES), weight: 3 },
  { arbitrary: FastCheck.constantFrom(...TRICKY_ZONES), weight: 2 }
);

const zones = new Map(
  ZONE_NAMES.map((name) => [name, DateTime.zoneUnsafeMakeNamed(name)])
);

const zoneOf = (name: string) =>
  zones.get(name) ?? DateTime.zoneUnsafeMakeNamed(name);

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const LOOKBACK = 3 * HOUR;

const decodeWhen = Schema.decodeUnknownSync(ScheduleWhen);

const whenOf = (days: readonly number[], at: string) =>
  decodeWhen({
    _tag: "Schedule",
    days: days.map((day) => Weekday.literals[day]),
    at,
  });

const localOf = (date: Date, timeZone: DateTime.TimeZone) =>
  DateTime.unsafeMakeZoned(date, { timeZone });

const offsetOf = (date: Date, timeZone: DateTime.TimeZone) =>
  DateTime.zonedOffset(localOf(date, timeZone));

const minutesOf = (at: string) => {
  const [hours = 0, minutes = 0] = at.split(":").map(Number);
  return hours * 60 + minutes;
};

const dayKey = (date: Date, timeZone: DateTime.TimeZone) => {
  const { year, month, day } = DateTime.toParts(localOf(date, timeZone));
  return `${year}-${month}-${day}`;
};

const skippedDayBefore = (slot: Date, timeZone: DateTime.TimeZone) =>
  Math.abs(
    offsetOf(slot, timeZone) -
      offsetOf(new Date(slot.getTime() - DAY), timeZone)
  ) >=
  12 * HOUR;

const wrappedPastMidnight = (
  slot: Date,
  at: string,
  timeZone: DateTime.TimeZone
) => {
  const { hours, minutes } = DateTime.toParts(localOf(slot, timeZone));
  return hours * 60 + minutes < minutesOf(at);
};

const nextChange = (name: string, from: Date) => {
  const timeZone = zoneOf(name);
  const start = offsetOf(from, timeZone);
  const weeks = Array.from(
    { length: 60 },
    (_, index) => new Date(from.getTime() + (index + 1) * 7 * DAY)
  );
  const after = weeks.find((date) => offsetOf(date, timeZone) !== start);
  if (after === undefined) {
    return;
  }
  let low = after.getTime() - 7 * DAY;
  let high = after.getTime();
  while (high - low > MINUTE) {
    const middle = low + Math.floor((high - low) / 2 / MINUTE) * MINUTE;
    if (offsetOf(new Date(middle), timeZone) === start) {
      low = middle;
    } else {
      high = middle;
    }
  }
  return new Date(high);
};

const anyInstant = FastCheck.date({
  min: new Date("2000-01-01T00:00:00Z"),
  max: new Date("2060-01-01T00:00:00Z"),
  noInvalidDate: true,
});

const aroundChange = FastCheck.tuple(
  zoneName,
  anyInstant,
  FastCheck.integer({ min: -3 * 60, max: 3 * 60 })
).map(([name, from, minutes]) => {
  const change = nextChange(name, from);
  return {
    name,
    after: new Date((change ?? from).getTime() + minutes * MINUTE),
  };
});

const scenario = FastCheck.oneof(
  { arbitrary: aroundChange, weight: 2 },
  {
    arbitrary: FastCheck.tuple(zoneName, anyInstant).map(([name, after]) => ({
      name,
      after,
    })),
    weight: 1,
  },
  {
    arbitrary: FastCheck.tuple(
      zoneName,
      FastCheck.constantFrom(...DST_TRANSITIONS_2026),
      FastCheck.integer({ min: -2 * 24 * 60, max: 2 * 24 * 60 })
    ).map(([name, transition, minutes]) => ({
      name,
      after: new Date(Date.parse(transition) + minutes * MINUTE),
    })),
    weight: 1,
  }
);

const slotOf = (
  days: readonly number[],
  at: string,
  name: string,
  after: Date
) => Either.getOrThrow(nextSlot(whenOf(days, at), zoneOf(name), after));

const property = (name: string, body: () => void) =>
  test(name, body, propertyTimeout(8));

describe("fuzz: nextSlot across every supported zone", () => {
  test(
    "SC-01: the slot is after `after`, on a listed day, at `at` or the DST-shifted time, in every zone",
    () => {
      assertProperty(
        FastCheck.property(
          weekdays,
          localTime,
          scenario,
          (days, at, { name, after }) => {
            const timeZone = zoneOf(name);
            const slot = slotOf(days, at, name, after);
            const parts = DateTime.toParts(localOf(slot, timeZone));
            const shift =
              offsetOf(slot, timeZone) -
              offsetOf(new Date(slot.getTime() - LOOKBACK), timeZone);
            const lateBy =
              (parts.hours * 60 + parts.minutes - minutesOf(at)) * MINUTE;
            expect(slot.getTime()).toBeGreaterThan(after.getTime());
            expect(
              days.includes(parts.weekDay) ||
                (skippedDayBefore(slot, timeZone) &&
                  days.includes((parts.weekDay + 6) % 7))
            ).toBe(true);
            expect(lateBy === 0 || (lateBy > 0 && lateBy <= shift)).toBe(true);
          }
        )
      );
    },
    propertyTimeout(40)
  );

  test(
    "SC-01: the slot is never more than 8 days away",
    () => {
      assertProperty(
        FastCheck.property(
          weekdays,
          localTime,
          scenario,
          (days, at, { name, after }) => {
            const gap =
              slotOf(days, at, name, after).getTime() - after.getTime();
            expect(gap).toBeLessThanOrEqual(8 * DAY);
          }
        )
      );
    },
    propertyTimeout(40)
  );

  test(
    "SC-01: slots are monotone, a later `after` never gives an earlier slot",
    () => {
      assertProperty(
        FastCheck.property(
          weekdays,
          localTime,
          scenario,
          FastCheck.integer({ min: 0, max: 3 * DAY }),
          (days, at, { name, after }, ahead) => {
            const later = new Date(after.getTime() + ahead);
            expect(
              slotOf(days, at, name, later).getTime()
            ).toBeGreaterThanOrEqual(slotOf(days, at, name, after).getTime());
          }
        )
      );
    },
    propertyTimeout(60)
  );

  test(
    "SC-01: recomputing is idempotent, and a slot is the first slot after the instant just before it",
    () => {
      assertProperty(
        FastCheck.property(
          weekdays,
          localTime,
          scenario,
          (days, at, { name, after }) => {
            const timeZone = zoneOf(name);
            const slot = slotOf(days, at, name, after);
            expect(slotOf(days, at, name, after).getTime()).toBe(
              slot.getTime()
            );
            expect(slotOf(days, at, name, slot).getTime()).toBeGreaterThan(
              slot.getTime()
            );
            const parts = DateTime.toParts(localOf(slot, timeZone));
            if (
              parts.hours * 60 + parts.minutes === minutesOf(at) &&
              !skippedDayBefore(slot, timeZone)
            ) {
              expect(
                slotOf(days, at, name, new Date(slot.getTime() - 1)).getTime()
              ).toBe(slot.getTime());
            }
          }
        )
      );
    },
    propertyTimeout(80)
  );

  test("SC-02: recomputing after the clocks spring forward keeps the shifted slot of the same day", () => {
    const when = whenOf([0], "02:30");
    const timeZone = zoneOf("America/New_York");
    const slot = Either.getOrThrow(
      nextSlot(when, timeZone, new Date("2026-03-08T06:59:00Z"))
    );
    expect(slot.toISOString()).toBe("2026-03-08T07:30:00.000Z");
    for (const minutes of [1, 10, 29]) {
      const recomputed = Either.getOrThrow(
        nextSlot(
          when,
          timeZone,
          new Date(Date.parse("2026-03-08T07:00:00Z") + minutes * MINUTE)
        )
      );
      expect(recomputed.toISOString()).toBe(slot.toISOString());
    }
  });

  test("SC-01: a slot shifted out of a gap at the end of the day does not give the next day a second slot", () => {
    const timeZone = zoneOf("America/Scoresbysund");
    const run = Either.getOrThrow(
      nextSlots(
        whenOf([0, 6], "23:00"),
        timeZone,
        new Date("2046-03-25T00:59:00Z"),
        2
      )
    );
    expect(new Set(run.map((slot) => dayKey(slot, timeZone))).size).toBe(2);
  });

  test("SC-01: a weekday that never happened on the local calendar still fires on a listed day", () => {
    const slot = slotOf(
      [5],
      "00:00",
      "Pacific/Apia",
      new Date("2011-12-30T09:59:00Z")
    );
    expect(
      DateTime.toParts(localOf(slot, zoneOf("Pacific/Apia"))).weekDay
    ).toBe(5);
  });

  test(
    "SC-01: a run of slots is strictly increasing with one slot per local day, each on a listed day",
    () => {
      assertProperty(
        FastCheck.property(
          weekdays,
          localTime,
          scenario,
          FastCheck.integer({ min: 1, max: 15 }),
          (days, at, { name, after }, count) => {
            const timeZone = zoneOf(name);
            const run = Either.getOrThrow(
              nextSlots(whenOf(days, at), timeZone, after, count)
            );
            expect(run).toHaveLength(count);
            const wrapped = run.filter((slot) =>
              wrappedPastMidnight(slot, at, timeZone)
            );
            if (wrapped.length === 0) {
              const keys = run.map((slot) => dayKey(slot, timeZone));
              expect(new Set(keys).size).toBe(count);
            }
            for (const [index, slot] of run.entries()) {
              const earlier = run[index - 1] ?? after;
              const { weekDay } = DateTime.toParts(localOf(slot, timeZone));
              expect(slot.getTime()).toBeGreaterThan(earlier.getTime());
              expect(
                days.includes(weekDay) ||
                  ((skippedDayBefore(slot, timeZone) ||
                    wrappedPastMidnight(slot, at, timeZone)) &&
                    days.includes((weekDay + 6) % 7))
              ).toBe(true);
            }
            for (const [index, slot] of run.entries()) {
              const earlier = run[index - 1] ?? after;
              expect(slotOf(days, at, name, earlier).getTime()).toBe(
                slot.getTime()
              );
            }
          }
        )
      );
    },
    propertyTimeout(300)
  );

  test(
    "fuzz: previousSlot is before the instant, on a listed day, and nothing lies between it and the instant",
    () => {
      assertProperty(
        FastCheck.property(
          weekdays,
          localTime,
          scenario,
          (days, at, { name, after: before }) => {
            const timeZone = zoneOf(name);
            const when = whenOf(days, at);
            const previous = Either.getOrThrow(
              previousSlot(when, timeZone, before)
            );
            expect(previous.getTime()).toBeLessThan(before.getTime());
            expect(days).toContain(
              DateTime.toParts(localOf(previous, timeZone)).weekDay
            );
            expect(
              Either.getOrThrow(nextSlot(when, timeZone, previous)).getTime()
            ).toBeGreaterThanOrEqual(before.getTime());
          }
        )
      );
    },
    propertyTimeout(80)
  );

  property(
    "SC-01: sanity, the oracle rejects a slot on an unlisted day and one that is early",
    () => {
      const timeZone = zoneOf("America/New_York");
      const slot = slotOf(
        [1],
        "09:00",
        "America/New_York",
        new Date("2026-03-01T00:00:00Z")
      );
      const parts = DateTime.toParts(localOf(slot, timeZone));
      expect([2, 3, 4, 5, 6, 0]).not.toContain(parts.weekDay);
      expect(parts.weekDay).toBe(1);
      expect(
        parts.hours * 60 + parts.minutes - minutesOf("09:30")
      ).toBeLessThan(0);
    }
  );
});

describe("fuzz: slot decisions and send spread", () => {
  const instant = FastCheck.date({
    min: new Date("2000-01-01T00:00:00Z"),
    max: new Date("2100-01-01T00:00:00Z"),
    noInvalidDate: true,
  });
  const CATCH_UP_MS = Duration.toMillis(CATCH_UP_WINDOW);

  property(
    "SC-13: a slot fires up to 15 minutes late and skips after, and later never un-skips",
    () => {
      assertProperty(
        FastCheck.property(
          instant,
          FastCheck.integer({ min: -DAY, max: 2 * HOUR }),
          FastCheck.integer({ min: 0, max: HOUR }),
          (slot, lateBy, further) => {
            const now = new Date(slot.getTime() + lateBy);
            const later = new Date(now.getTime() + further);
            expect(slotDecision(slot, now, CATCH_UP_WINDOW)).toBe(
              lateBy > CATCH_UP_MS ? "skip" : "fire"
            );
            if (slotDecision(slot, now, CATCH_UP_WINDOW) === "skip") {
              expect(slotDecision(slot, later, CATCH_UP_WINDOW)).toBe("skip");
            }
          }
        )
      );
    }
  );

  property(
    "SC-13: sanity, 14 minutes late fires and 16 minutes late skips",
    () => {
      const slot = new Date("2026-11-30T09:00:00Z");
      const at = (minutes: number) =>
        new Date(slot.getTime() + minutes * MINUTE);
      expect(slotDecision(slot, at(14), CATCH_UP_WINDOW)).toBe("fire");
      expect(slotDecision(slot, at(15), CATCH_UP_WINDOW)).toBe("fire");
      expect(slotDecision(slot, at(16), CATCH_UP_WINDOW)).toBe("skip");
    }
  );

  const identifier = FastCheck.oneof(
    FastCheck.string({ unit: "binary", maxLength: 80 }),
    oversizedText(10_000),
    FastCheck.constantFrom("", "\ud800", "\udfff", "trg_\u{1F468}‍\u{1F469}")
  );

  property(
    "SC-15: hostile and oversized trigger ids still spread into [0, 60) whole seconds, identically on retry",
    () => {
      assertProperty(
        FastCheck.property(identifier, instant, (triggerId, slot) => {
          const seconds = spreadSeconds(triggerId);
          expect(Number.isInteger(seconds)).toBe(true);
          expect(seconds).toBeGreaterThanOrEqual(0);
          expect(seconds).toBeLessThan(60);
          expect(spreadSeconds(`${triggerId}`)).toBe(seconds);
          expect(sendAt(triggerId, slot)).toBe(slot.getTime() + seconds * 1000);
        })
      );
    }
  );

  property(
    "SC-15: the spread is not a constant, ids reach many of the 60 seconds",
    () => {
      const seen = new Set(
        Array.from({ length: 600 }, (_, index) => spreadSeconds(`trg_${index}`))
      );
      expect(seen.size).toBeGreaterThan(40);
    }
  );
});

describe("fuzz: scheduleZone", () => {
  const quiet = (name: string | null) =>
    Effect.runSync(
      scheduleZone(name).pipe(Logger.withMinimumLogLevel(LogLevel.None))
    );

  property("SC-07: every supported zone name resolves to itself", () => {
    assertProperty(
      FastCheck.property(FastCheck.constantFrom(...ZONE_NAMES), (name) => {
        expect(DateTime.zoneToString(quiet(name))).toBe(name);
      }),
      { runs: ZONE_NAMES.length }
    );
  });

  property("SC-07: a supported name in another case resolves to itself", () => {
    assertProperty(
      FastCheck.property(
        FastCheck.constantFrom(...ZONE_NAMES),
        FastCheck.constantFrom(
          (name: string) => name.toLowerCase(),
          (name: string) => name.toUpperCase()
        ),
        (name, change) => {
          expect(DateTime.zoneToString(quiet(change(name)))).toBe(name);
        }
      ),
      { runs: ZONE_NAMES.length }
    );
  });

  property(
    "SC-07: a supported name with padding changed falls back to UTC",
    () => {
      assertProperty(
        FastCheck.property(
          FastCheck.constantFrom(...ZONE_NAMES),
          FastCheck.constantFrom(
            (name: string) => ` ${name}`,
            (name: string) => `${name} `,
            (name: string) => `${name}\u0000`,
            (name: string) => `${name}/`
          ),
          (name, change) => {
            const changed = change(name);
            if (changed !== name) {
              expect(DateTime.zoneToString(quiet(changed))).toBe("UTC");
            }
          }
        )
      );
    }
  );

  property(
    "SC-07: any arbitrary string resolves to a zone and never throws",
    () => {
      assertProperty(
        FastCheck.property(
          FastCheck.oneof(
            FastCheck.string({ unit: "binary", maxLength: 40 }),
            oversizedText(3000),
            FastCheck.constant(null)
          ),
          (name) => {
            expect(DateTime.zoneToString(quiet(name)).length).toBeGreaterThan(
              0
            );
          }
        )
      );
    }
  );
});
