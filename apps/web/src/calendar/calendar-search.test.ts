import { describe, expect, test } from "bun:test";
import { parseLocalDate } from "@avazal/schema/zoned-time";
import {
  calendarPlace,
  eventSearch,
  placeSearch,
  validateCalendarSearch,
} from "@/calendar/calendar-search";

const today = parseLocalDate("2026-10-21");

describe("validateCalendarSearch", () => {
  test("keeps a real date and a non-default view", () => {
    expect(
      validateCalendarSearch({ date: "2026-11-03", view: "month" })
    ).toEqual({ date: "2026-11-03", view: "month" });
  });

  test("maps the old week param onto date", () => {
    expect(validateCalendarSearch({ week: "2026-10-26" })).toEqual({
      date: "2026-10-26",
    });
  });

  test("drops bad dates, unknown views and the default view", () => {
    expect(
      validateCalendarSearch({ date: "2026-02-30", view: "year" })
    ).toEqual({});
    expect(validateCalendarSearch({ view: "week" })).toEqual({});
  });

  test("keeps a selected event, with or without its day", () => {
    expect(
      validateCalendarSearch({ date: "2026-10-22", event: "evt_1" })
    ).toEqual({ date: "2026-10-22", event: "evt_1" });
    expect(validateCalendarSearch({ event: "evt_1" })).toEqual({
      event: "evt_1",
    });
    expect(validateCalendarSearch({ date: "2026-10-22", event: "" })).toEqual({
      date: "2026-10-22",
    });
  });
});

describe("eventSearch", () => {
  test("opens the event's day in the day view", () => {
    expect(eventSearch(today, "evt_1")).toEqual({
      date: "2026-10-21",
      event: "evt_1",
      view: "day",
    });
  });
});

describe("calendarPlace", () => {
  test("falls back to today's week", () => {
    expect(calendarPlace({}, today)).toEqual({ date: today, view: "week" });
  });
});

describe("placeSearch", () => {
  test("omits today and the default view", () => {
    expect(placeSearch({ date: today, view: "week" }, today)).toEqual({});
  });

  test("writes other days and views", () => {
    expect(
      placeSearch({ date: parseLocalDate("2026-10-22"), view: "day" }, today)
    ).toEqual({ date: "2026-10-22", view: "day" });
  });
});
