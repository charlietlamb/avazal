import { expect, test } from "bun:test";
import type { CalendarEventView } from "@avazal/schema/calendar/api";
import { CalendarEventWireId, CalendarId } from "@avazal/schema/calendar/api";
import { CalendarDate } from "@avazal/schema/calendar/calendar";
import { renderToStaticMarkup } from "react-dom/server";
import { DayColumn } from "@/calendar/grid/day-column";

const BEN_OUT_CHIP = /data-all-day="Ben out"[^>]*>.*Ben out/;
const STANDUP_AT_NINE = /data-event="Standup"[^>]*style="[^"]*top:37.5%/;

const event = (
  title: string,
  time: CalendarEventView["time"],
  kind: CalendarEventView["kind"] = "default"
): CalendarEventView => ({
  id: CalendarEventWireId.make(title),
  calendarId: CalendarId.make("cal"),
  title,
  time,
  kind,
  availability: "busy",
  status: "confirmed",
  meetingLink: null,
});

test("renders all-day events as chips and timed events at their offset", () => {
  const html = renderToStaticMarkup(
    <DayColumn
      day={{ year: 2026, month: 10, day: 29 }}
      events={[
        event(
          "Ben out",
          {
            _tag: "AllDay",
            startDate: CalendarDate.make("2026-10-29"),
            endDate: CalendarDate.make("2026-10-30"),
          },
          "outOfOffice"
        ),
        event("Standup", {
          _tag: "Timed",
          start: new Date("2026-10-29T09:00:00Z"),
          end: new Date("2026-10-29T10:00:00Z"),
          timeZone: "Europe/London",
        }),
      ]}
      timeZone="Europe/London"
    />
  );
  expect(html).toMatch(BEN_OUT_CHIP);
  expect(html).toMatch(STANDUP_AT_NINE);
  expect(html).toContain("09:00");
});
