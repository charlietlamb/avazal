import { describe, expect, test } from "bun:test";
import {
  nextSlot,
  nextSlots,
} from "@avazal/schema/ambient/triggers/schedule-slots";
import type { ScheduleWhen } from "@avazal/schema/ambient/triggers/trigger";
import type { Weekday } from "@avazal/schema/calendar/scheduling";
import {
  CATCH_UP_WINDOW,
  scheduleZone,
  slotDecision,
  spreadSeconds,
} from "@avazal/triggers/schedules/schedule";
import { DateTime, Duration, Effect, Either, Logger } from "effect";

const EVERY_DAY: readonly [Weekday, ...Weekday[]] = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];

const WEEKDAYS: readonly [Weekday, ...Weekday[]] = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
];

const schedule = (
  at: string,
  days: readonly [Weekday, ...Weekday[]] = EVERY_DAY
): ScheduleWhen => ({ _tag: "Schedule", days, at, reads: [] });

const slots = (
  when: ScheduleWhen,
  zone: string,
  after: string,
  count: number
) =>
  Either.getOrThrow(
    nextSlots(when, DateTime.zoneUnsafeMakeNamed(zone), new Date(after), count)
  );

const iso = (dates: readonly Date[]) => dates.map((date) => date.toISOString());

describe("nextSlot across DST", () => {
  test.each([
    {
      id: "SC-02",
      name: "New York 02:30 on 2026-03-08 fires once at 03:30 local",
      zone: "America/New_York",
      when: schedule("02:30"),
      after: "2026-03-07T12:00:00Z",
      expected: ["2026-03-08T07:30:00.000Z", "2026-03-09T06:30:00.000Z"],
    },
    {
      id: "SC-03",
      name: "New York 01:30 on 2026-11-01 fires once, at the first 01:30",
      zone: "America/New_York",
      when: schedule("01:30"),
      after: "2026-10-31T12:00:00Z",
      expected: ["2026-11-01T05:30:00.000Z", "2026-11-02T06:30:00.000Z"],
    },
    {
      id: "SC-04",
      name: "London 01:30 on 2026-03-29 fires once at 02:30 local",
      zone: "Europe/London",
      when: schedule("01:30"),
      after: "2026-03-28T12:00:00Z",
      expected: ["2026-03-29T01:30:00.000Z", "2026-03-30T00:30:00.000Z"],
    },
    {
      id: "SC-04",
      name: "London 01:30 on 2026-10-25 fires once, at the first 01:30",
      zone: "Europe/London",
      when: schedule("01:30"),
      after: "2026-10-24T12:00:00Z",
      expected: ["2026-10-25T00:30:00.000Z", "2026-10-26T01:30:00.000Z"],
    },
    {
      id: "SC-04",
      name: "London 01:01 asked from the second 01:00 on 2028-10-29 waits for the next day",
      zone: "Europe/London",
      when: schedule("01:01"),
      after: "2028-10-29T01:00:00Z",
      expected: ["2028-10-30T01:01:00.000Z", "2028-10-31T01:01:00.000Z"],
    },
    {
      id: "SC-04",
      name: "Troll's two-hour autumn overlap fires the first 01:30 only",
      zone: "Antarctica/Troll",
      when: schedule("01:30"),
      after: "2026-10-25T00:45:00Z",
      expected: ["2026-10-26T01:30:00.000Z", "2026-10-27T01:30:00.000Z"],
    },
    {
      id: "SC-05",
      name: "weekdays at 9:00 in New York are 14:00Z, then 13:00Z after the change",
      zone: "America/New_York",
      when: schedule("09:00", WEEKDAYS),
      after: "2026-03-06T00:00:00Z",
      expected: ["2026-03-06T14:00:00.000Z", "2026-03-09T13:00:00.000Z"],
    },
    {
      id: "SC-06",
      name: "Kathmandu's +05:45 offset",
      zone: "Asia/Kathmandu",
      when: schedule("09:00"),
      after: "2026-06-01T00:00:00Z",
      expected: ["2026-06-01T03:15:00.000Z", "2026-06-02T03:15:00.000Z"],
    },
    {
      id: "SC-06",
      name: "Lord Howe's 30-minute spring gap shifts 02:15 to 02:45",
      zone: "Australia/Lord_Howe",
      when: schedule("02:15"),
      after: "2026-10-03T00:00:00Z",
      expected: ["2026-10-03T15:45:00.000Z", "2026-10-04T15:15:00.000Z"],
    },
    {
      id: "SC-06",
      name: "Lord Howe's 30-minute autumn overlap fires the first 01:45 only",
      zone: "Australia/Lord_Howe",
      when: schedule("01:45"),
      after: "2026-04-04T00:00:00Z",
      expected: ["2026-04-04T14:45:00.000Z", "2026-04-05T15:15:00.000Z"],
    },
  ])("$id: $name", ({ zone, when, after, expected }) => {
    expect(iso(slots(when, zone, after, 2))).toEqual([...expected]);
  });
});

describe("weekdays", () => {
  test("SC-08: Sunday is a Sunday", () => {
    expect(
      iso(
        slots(schedule("08:00", ["sunday"]), "UTC", "2026-11-25T00:00:00Z", 2)
      )
    ).toEqual(["2026-11-29T08:00:00.000Z", "2026-12-06T08:00:00.000Z"]);
  });

  test("Monday to Friday never fires on a weekend", () => {
    expect(
      iso(slots(schedule("09:00", WEEKDAYS), "UTC", "2026-11-27T10:00:00Z", 2))
    ).toEqual(["2026-11-30T09:00:00.000Z", "2026-12-01T09:00:00.000Z"]);
  });

  test("a slot exactly at after is not returned again", () => {
    expect(
      iso(slots(schedule("09:00"), "UTC", "2026-11-28T09:00:00Z", 1))
    ).toEqual(["2026-11-29T09:00:00.000Z"]);
  });
});

describe("nextSlots", () => {
  test("lists the editor's next three Fridays at 16:00", () => {
    expect(
      iso(
        slots(
          schedule("16:00", ["friday"]),
          "Europe/London",
          "2026-11-28T23:45:00Z",
          3
        )
      )
    ).toEqual([
      "2026-12-04T16:00:00.000Z",
      "2026-12-11T16:00:00.000Z",
      "2026-12-18T16:00:00.000Z",
    ]);
  });

  test("each slot is the nextSlot after the one before", () => {
    const when = schedule("01:30", WEEKDAYS);
    const zone = DateTime.zoneUnsafeMakeNamed("America/New_York");
    const listed = slots(when, "America/New_York", "2026-10-28T00:00:00Z", 6);
    const chained = listed
      .slice(0, -1)
      .map((slot) =>
        Either.getOrThrow(nextSlot(when, zone, slot)).toISOString()
      );
    expect(chained).toEqual(iso(listed.slice(1)));
  });

  test("a count of zero lists nothing", () => {
    expect(slots(schedule("09:00"), "UTC", "2026-11-28T00:00:00Z", 0)).toEqual(
      []
    );
  });
});

describe("SC-13: slotDecision catch-up window", () => {
  const slot = new Date("2026-11-30T09:00:00Z");
  const late = (minutes: number) =>
    new Date(slot.getTime() + Duration.toMillis(Duration.minutes(minutes)));

  test.each([
    { minutes: -1, expected: "fire" },
    { minutes: 0, expected: "fire" },
    { minutes: 14, expected: "fire" },
    { minutes: 15, expected: "fire" },
    { minutes: 16, expected: "skip" },
    { minutes: 300, expected: "skip" },
  ])("$minutes minutes late: $expected", ({ minutes, expected }) => {
    expect(slotDecision(slot, late(minutes), CATCH_UP_WINDOW)).toBe(expected);
  });
});

const zoneLogged = (name: string | null) => {
  const lines: string[] = [];
  const capture = Logger.map(Logger.logfmtLogger, (line) => {
    lines.push(line);
  });
  const zone = Effect.runSync(
    scheduleZone(name).pipe(
      Effect.provide(Logger.replace(Logger.defaultLogger, capture))
    )
  );
  return { zone: DateTime.zoneToString(zone), lines };
};

describe("SC-07: scheduleZone", () => {
  test.each([
    null,
    "",
    "Mars/Olympus_Mons",
    "UTC+5",
    "Europe/London ",
  ])("%p falls back to UTC and logs it", (name) => {
    const { zone, lines } = zoneLogged(name);
    expect(zone).toBe("UTC");
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("schedule zone unknown, using UTC");
  });

  test.each([
    ["america/new_york", "America/New_York"],
    ["europe/london", "Europe/London"],
    ["utc", "UTC"],
  ])("%p resolves to %p without a log", (name, canonical) => {
    expect(zoneLogged(name)).toEqual({ zone: canonical, lines: [] });
  });

  test("a known zone is kept without a log", () => {
    expect(zoneLogged("Asia/Kathmandu")).toEqual({
      zone: "Asia/Kathmandu",
      lines: [],
    });
  });
});

describe("SC-15: spreadSeconds", () => {
  test("is pinned for a known id, so every process and retry agrees", () => {
    expect(spreadSeconds("trg_abc")).toBe(9);
  });
});
