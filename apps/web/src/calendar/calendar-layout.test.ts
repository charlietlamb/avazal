import { describe, expect, test } from "bun:test";
import { CalendarDate } from "@avazal/schema/calendar";
import type { CalendarEventView } from "@avazal/schema/calendar-api";
import {
  allDayOn,
  dayWindow,
  mentionedDay,
  timedBlocks,
  weekDays,
} from "@/calendar/calendar-layout";

const LONDON = "Europe/London";
const NEW_YORK = "America/New_York";
const THURSDAY = { year: 2026, month: 10, day: 29 };

const timed = (id: string, start: string, end: string): CalendarEventView => ({
  id,
  calendarId: "cal",
  title: id,
  time: {
    _tag: "Timed",
    start: new Date(start),
    end: new Date(end),
    timeZone: LONDON,
  },
  kind: "default",
  availability: "busy",
  status: "confirmed",
  meetingLink: null,
});

const benOut: CalendarEventView = {
  ...timed("Ben out", "2026-10-29T00:00:00Z", "2026-10-30T00:00:00Z"),
  time: {
    _tag: "AllDay",
    startDate: CalendarDate.make("2026-10-29"),
    endDate: CalendarDate.make("2026-10-30"),
  },
  kind: "outOfOffice",
};

describe("mentionedDay", () => {
  const wednesday = new Date("2026-10-28T12:00:00Z");
  test("resolves the next weekday a thread names", () => {
    expect(
      mentionedDay("Can we meet Thursday at 3?", wednesday, LONDON)
    ).toEqual(THURSDAY);
    expect(mentionedDay("how about monday", wednesday, LONDON)).toEqual({
      year: 2026,
      month: 11,
      day: 2,
    });
  });
  test("keeps today when the thread names today and ignores text without a day", () => {
    expect(mentionedDay("Wednesday works", wednesday, LONDON)).toEqual({
      year: 2026,
      month: 10,
      day: 28,
    });
    expect(
      mentionedDay("Thanks for the update", wednesday, LONDON)
    ).toBeUndefined();
    expect(
      mentionedDay("Thursdays are busy", wednesday, LONDON)
    ).toBeUndefined();
  });
});

describe("dayWindow", () => {
  test("spans the viewer's local day, 25 hours when clocks fall back", () => {
    const { from, to } = dayWindow({ year: 2026, month: 11, day: 1 }, NEW_YORK);
    expect(from.toISOString()).toBe("2026-11-01T04:00:00.000Z");
    expect(to.getTime() - from.getTime()).toBe(25 * 3_600_000);
  });
  test("starts weeks on Monday", () => {
    expect(weekDays(THURSDAY)[0]).toEqual({ year: 2026, month: 10, day: 26 });
    expect(weekDays(THURSDAY)).toHaveLength(7);
  });
});

describe("allDayOn", () => {
  test("covers start date up to the exclusive end date", () => {
    expect(allDayOn(benOut, THURSDAY)).toBe(true);
    expect(allDayOn(benOut, { year: 2026, month: 10, day: 30 })).toBe(false);
  });
});

describe("timedBlocks", () => {
  test("places blocks at their wall-clock offset", () => {
    const [block] = timedBlocks(
      [timed("Standup", "2026-10-29T09:00:00Z", "2026-10-29T10:00:00Z")],
      THURSDAY,
      LONDON
    );
    expect(block).toMatchObject({
      top: 9 / 24,
      height: 1 / 24,
      lane: 0,
      lanes: 1,
    });
  });
  test("keeps noon at noon across a DST change and clamps across midnight", () => {
    const sunday = { year: 2026, month: 11, day: 1 };
    const blocks = timedBlocks(
      [
        timed("Lunch", "2026-11-01T17:00:00Z", "2026-11-01T18:00:00Z"),
        timed("Red-eye", "2026-11-02T03:00:00Z", "2026-11-02T09:00:00Z"),
      ],
      sunday,
      NEW_YORK
    );
    expect(blocks.map(({ event, top }) => [event.title, top])).toEqual([
      ["Lunch", 0.5],
      ["Red-eye", 22 / 24],
    ]);
    expect(blocks[1]?.height).toBe(2 / 24);
  });
  test("splits overlapping events into side-by-side lanes", () => {
    const blocks = timedBlocks(
      [
        timed("B", "2026-10-29T09:30:00Z", "2026-10-29T10:30:00Z"),
        timed("A", "2026-10-29T09:00:00Z", "2026-10-29T10:00:00Z"),
        timed("C", "2026-10-29T11:00:00Z", "2026-10-29T12:00:00Z"),
      ],
      THURSDAY,
      LONDON
    );
    expect(
      blocks.map(({ event, lane, lanes }) => [event.title, lane, lanes])
    ).toEqual([
      ["A", 0, 2],
      ["B", 1, 2],
      ["C", 0, 1],
    ]);
  });
});
