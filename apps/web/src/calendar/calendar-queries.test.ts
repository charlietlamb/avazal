import { describe, expect, test } from "bun:test";
import type { CalendarEventView } from "@avazal/schema/calendar/api";
import { QueryClient } from "@tanstack/react-query";
import {
  calendarEventsQuery,
  coveringEvents,
} from "@/calendar/calendar-queries";

const EVENTS: readonly CalendarEventView[] = [];

const span = (from: string, to: string, timeZone = "Europe/London") => ({
  from: new Date(from),
  to: new Date(to),
  timeZone,
});

const cached = () => {
  const client = new QueryClient();
  client.setQueryData(
    calendarEventsQuery(span("2026-11-02T00:00:00Z", "2026-11-09T00:00:00Z"))
      .queryKey,
    EVENTS
  );
  return client;
};

describe("coveringEvents", () => {
  test("reuses a cached week for a day inside it", () => {
    expect(
      coveringEvents(
        cached(),
        span("2026-11-04T00:00:00Z", "2026-11-05T00:00:00Z")
      )
    ).toBe(EVENTS);
  });

  test("ignores windows that are not covered or are in another zone", () => {
    const client = cached();
    expect(
      coveringEvents(
        client,
        span("2026-11-08T00:00:00Z", "2026-11-10T00:00:00Z")
      )
    ).toBeUndefined();
    expect(
      coveringEvents(
        client,
        span("2026-11-04T00:00:00Z", "2026-11-05T00:00:00Z", "UTC")
      )
    ).toBeUndefined();
  });
});
