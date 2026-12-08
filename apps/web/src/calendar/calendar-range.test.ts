import { describe, expect, test } from "bun:test";
import type { CalendarEventView } from "@avazal/schema/calendar/api";
import { CalendarEventWireId, CalendarId } from "@avazal/schema/calendar/api";
import { CalendarDate } from "@avazal/schema/calendar/calendar";
import { localDateKey, parseLocalDate } from "@avazal/schema/time/zoned-time";
import {
  calendarTitle,
  daysWindow,
  eventsOn,
  isoWeek,
  monthGrid,
  rangeDays,
  relativeDay,
  stepDate,
  stripDays,
} from "@/calendar/calendar-range";

const date = parseLocalDate;
const keys = (days: readonly { year: number; month: number; day: number }[]) =>
  days.map(localDateKey);

describe("isoWeek", () => {
  test.each([
    ["2026-10-21", 43],
    ["2026-10-26", 44],
    ["2026-01-01", 1],
    ["2027-01-01", 53],
    ["2024-12-30", 1],
  ])("%s is week %i", (key, week) => {
    expect(isoWeek(date(key))).toBe(week);
  });
});

describe("rangeDays", () => {
  test("day is the day itself", () => {
    expect(keys(rangeDays("day", date("2026-10-21")))).toEqual(["2026-10-21"]);
  });

  test("week runs Monday to Sunday", () => {
    const days = keys(rangeDays("week", date("2026-10-21")));
    expect(days[0]).toBe("2026-10-19");
    expect(days.at(-1)).toBe("2026-10-25");
  });

  test("month is six weeks from the Monday on or before the first", () => {
    const days = keys(monthGrid(date("2026-10-21")));
    expect(days).toHaveLength(42);
    expect(days[0]).toBe("2026-09-28");
    expect(days.at(-1)).toBe("2026-11-08");
  });
});

describe("stepDate", () => {
  test.each([
    ["day", 1, "2026-10-22"],
    ["week", -1, "2026-10-14"],
    ["month", 1, "2026-11-01"],
    ["month", -1, "2026-09-01"],
  ] as const)("%s by %i", (view, direction, expected) => {
    expect(localDateKey(stepDate(view, date("2026-10-21"), direction))).toBe(
      expected
    );
  });

  test("month steps across the year", () => {
    expect(localDateKey(stepDate("month", date("2026-12-15"), 1))).toBe(
      "2027-01-01"
    );
  });
});

describe("relativeDay", () => {
  const today = date("2026-10-21");

  test.each([
    ["2026-10-21", "Today"],
    ["2026-10-22", "Tomorrow"],
    ["2026-10-20", "Yesterday"],
    ["2026-10-24", "This week"],
    ["2026-10-28", "Next week"],
    ["2026-10-13", "Last week"],
    ["2026-11-20", null],
  ])("%s is %s", (key, label) => {
    expect(relativeDay(date(key), today)).toBe(label);
  });
});

const event = (
  id: string,
  time: CalendarEventView["time"]
): CalendarEventView => ({
  id: CalendarEventWireId.make(id),
  calendarId: CalendarId.make("cal_1"),
  title: id,
  time,
  kind: "default",
  availability: "busy",
  status: "confirmed",
  meetingLink: null,
});

const timed = (id: string, start: string, end: string) =>
  event(id, {
    _tag: "Timed",
    start: new Date(start),
    end: new Date(end),
    timeZone: "Europe/London",
  });

describe("daysWindow", () => {
  test("uses the same day for both bounds when the range is one day", () => {
    const window = daysWindow(
      rangeDays("day", date("2026-10-21")),
      "Europe/London"
    );
    expect(window.from.toISOString()).toBe("2026-10-20T23:00:00.000Z");
    expect(window.to.toISOString()).toBe("2026-10-21T23:00:00.000Z");
  });

  test("runs from the first midnight to the midnight after the last day", () => {
    const window = daysWindow(
      rangeDays("week", date("2026-10-21")),
      "Europe/London"
    );
    expect(window.from.toISOString()).toBe("2026-10-18T23:00:00.000Z");
    expect(window.to.toISOString()).toBe("2026-10-26T00:00:00.000Z");
  });
});

describe("eventsOn", () => {
  const events = [
    timed("late", "2026-10-21T15:00:00Z", "2026-10-21T16:00:00Z"),
    event("out", {
      _tag: "AllDay",
      startDate: CalendarDate.make("2026-10-21"),
      endDate: CalendarDate.make("2026-10-23"),
    }),
    timed("early", "2026-10-21T08:00:00Z", "2026-10-21T09:00:00Z"),
    timed("tomorrow", "2026-10-22T08:00:00Z", "2026-10-22T09:00:00Z"),
  ];

  test("keeps the day's events, all-day first, then by start", () => {
    expect(
      eventsOn(events, date("2026-10-21"), "Europe/London").map(({ id }) => id)
    ).toEqual([
      CalendarEventWireId.make("out"),
      CalendarEventWireId.make("early"),
      CalendarEventWireId.make("late"),
    ]);
  });

  test("spans all-day events across their days", () => {
    expect(
      eventsOn(events, date("2026-10-22"), "Europe/London").map(({ id }) => id)
    ).toEqual([
      CalendarEventWireId.make("out"),
      CalendarEventWireId.make("tomorrow"),
    ]);
  });
});

describe("stripDays", () => {
  test("shows the work week for a weekday", () => {
    expect(keys(stripDays(date("2026-10-28")))).toEqual([
      "2026-10-26",
      "2026-10-27",
      "2026-10-28",
      "2026-10-29",
      "2026-10-30",
    ]);
  });

  test("shows the whole week for a weekend day", () => {
    expect(stripDays(date("2026-10-25"))).toHaveLength(7);
  });
});

describe("calendarTitle", () => {
  test.each([
    ["day", "Wednesday 21 October"],
    ["week", "October 2026 – Week 43"],
    ["month", "October 2026"],
  ] as const)("titles the %s view", (view, expected) => {
    expect(calendarTitle(view, date("2026-10-21"))).toBe(expected);
  });
});
