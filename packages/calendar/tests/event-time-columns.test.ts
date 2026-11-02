import { describe, expect, it } from "bun:test";
import { CalendarDate, type EventTime } from "@avazal/schema/calendar";
import {
  storedEventKind,
  storedEventTime,
  storedEventTimeColumns,
} from "../src/repositories/event-time-columns";

const timed: EventTime = {
  _tag: "Timed",
  start: new Date("2026-04-16T09:00:00Z"),
  end: new Date("2026-04-16T10:00:00Z"),
  timeZone: "Europe/London",
};
const allDay: EventTime = {
  _tag: "AllDay",
  startDate: CalendarDate.make("2026-04-16"),
  endDate: CalendarDate.make("2026-04-17"),
};

describe("stored event time", () => {
  it("reads back what it writes", () => {
    expect(storedEventTime(storedEventTimeColumns(timed))).toEqual(timed);
    expect(storedEventTime(storedEventTimeColumns(allDay))).toEqual(allDay);
  });

  it("drops a row whose columns contradict its kind", () => {
    expect(
      storedEventTime({ ...storedEventTimeColumns(allDay), timeKind: "Timed" })
    ).toBeUndefined();
  });

  it("reads an unknown kind as a default event", () => {
    expect(storedEventKind("focusTime")).toBe("focusTime");
    expect(storedEventKind("somethingNew")).toBe("default");
  });
});
