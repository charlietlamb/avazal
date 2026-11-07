import { describe, expect, test } from "bun:test";
import { CalendarDate } from "@avazal/schema/calendar/calendar";
import { eventTimeOf } from "../src/domain/event-time";

describe("eventTimeOf", () => {
  test("a timed event keeps its instants and the event's time zone", () => {
    expect(
      eventTimeOf(
        {
          dateTime: "2026-04-14T10:00:00+02:00",
          timeZone: "Europe/Berlin",
        },
        { dateTime: "2026-04-14T10:30:00+02:00" },
        "UTC"
      )
    ).toEqual({
      _tag: "Timed",
      start: new Date("2026-04-14T08:00:00Z"),
      end: new Date("2026-04-14T08:30:00Z"),
      timeZone: "Europe/Berlin",
    });
  });

  test("an all-day event stays calendar dates, never midnight instants", () => {
    expect(
      eventTimeOf({ date: "2026-04-16" }, { date: "2026-04-17" }, "UTC")
    ).toEqual({
      _tag: "AllDay",
      startDate: CalendarDate.make("2026-04-16"),
      endDate: CalendarDate.make("2026-04-17"),
    });
  });

  test("an event across the Europe/London clock change keeps its real length", () => {
    const time = eventTimeOf(
      { dateTime: "2026-03-29T00:30:00Z" },
      { dateTime: "2026-03-29T03:00:00+01:00" },
      "Europe/London"
    );

    expect(time).toEqual({
      _tag: "Timed",
      start: new Date("2026-03-29T00:30:00Z"),
      end: new Date("2026-03-29T02:00:00Z"),
      timeZone: "Europe/London",
    });
  });

  test("a time without dateTime or date is rejected", () => {
    expect(eventTimeOf({}, {}, "UTC")).toBeUndefined();
  });
});
