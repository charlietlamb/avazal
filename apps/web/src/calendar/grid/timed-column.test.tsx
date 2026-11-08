import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { TimedColumn } from "@/calendar/grid/timed-column";

const OFFERED_AT_TWO =
  /data-offer="Thu 29 Oct 2pm GMT"[^>]*style="top:58\.3[0-9]*%[^>]*>.*?Offered/;
const BOOKED = /data-offer="Thu 29 Oct 4pm GMT"[^>]*>.*?Booked/;

test("draws the draft's offered times on the day, marking booked ones", () => {
  const html = renderToStaticMarkup(
    <TimedColumn
      day={{ year: 2026, month: 10, day: 29 }}
      events={[]}
      offers={[
        {
          slot: {
            start: new Date("2026-10-29T14:00:00Z"),
            end: new Date("2026-10-29T15:00:00Z"),
            label: "Thu 29 Oct 2pm GMT",
          },
          taken: false,
          top: 14 / 24,
          height: 1 / 24,
        },
        {
          slot: {
            start: new Date("2026-10-29T16:00:00Z"),
            end: new Date("2026-10-29T16:30:00Z"),
            label: "Thu 29 Oct 4pm GMT",
          },
          taken: true,
          top: 16 / 24,
          height: 1 / 48,
        },
      ]}
      timeZone="Europe/London"
    />
  );
  expect(html).toMatch(OFFERED_AT_TWO);
  expect(html).toMatch(BOOKED);
  expect(html).not.toContain("line-through");
});
