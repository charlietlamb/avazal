import { describe, expect, test } from "bun:test";
import { CalendarDate } from "@avazal/schema/calendar/calendar";
import { busyOf, type CalendarBusySource } from "../../src/domain/busy";
import { span, zone } from "../support";

const LONDON = zone("Europe/London");

const meeting: CalendarBusySource = {
  availability: "busy",
  declined: false,
  kind: "default",
  timeZone: LONDON,
  time: {
    _tag: "Timed",
    start: new Date("2026-11-02T10:00Z"),
    end: new Date("2026-11-02T11:00Z"),
    timeZone: "UTC",
  },
};

const allDay = (startDate: string, endDate: string) => ({
  _tag: "AllDay" as const,
  startDate: CalendarDate.make(startDate),
  endDate: CalendarDate.make(endDate),
});

const ten = span("2026-11-02T10:00Z", "2026-11-02T11:00Z");

describe("busyOf", () => {
  test("a busy meeting is hard", () => {
    expect(busyOf(meeting)).toEqual({ interval: ten, weight: "hard" });
  });

  test("an event shown as free is soft", () => {
    expect(busyOf({ ...meeting, availability: "free" })).toEqual({
      interval: ten,
      weight: "soft",
    });
  });

  test("focus time is focus", () => {
    expect(busyOf({ ...meeting, kind: "focusTime" })?.weight).toBe("focus");
  });

  test("an Avazal hold is a hold even though it is shown as free", () => {
    expect(
      busyOf({ ...meeting, availability: "free", kind: "avazalHold" })?.weight
    ).toBe("hold");
  });

  test("an all-day out-of-office covers the local day and is hard", () => {
    expect(
      busyOf({
        ...meeting,
        availability: "free",
        kind: "outOfOffice",
        time: allDay("2026-11-03", "2026-11-04"),
      })
    ).toEqual({
      interval: span("2026-11-03T00:00Z", "2026-11-04T00:00Z"),
      weight: "hard",
    });
  });

  test("an all-day event in summer starts at local midnight", () => {
    expect(
      busyOf({ ...meeting, time: allDay("2026-07-01", "2026-07-02") })?.interval
    ).toEqual(span("2026-06-30T23:00Z", "2026-07-01T23:00Z"));
  });

  test("an all-day event starts at midnight in its calendar's zone", () => {
    expect(
      busyOf({
        ...meeting,
        timeZone: zone("Asia/Tokyo"),
        time: allDay("2026-11-03", "2026-11-04"),
      })?.interval
    ).toEqual(span("2026-11-02T15:00Z", "2026-11-03T15:00Z"));
  });

  test("a declined invite and a working location do not count", () => {
    expect(busyOf({ ...meeting, declined: true })).toBeUndefined();
    expect(busyOf({ ...meeting, kind: "workingLocation" })).toBeUndefined();
  });
});
