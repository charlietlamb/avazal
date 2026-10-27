import { describe, expect, test } from "bun:test";
import { CalendarDate } from "@avazal/schema/calendar";
import {
  crossLinkPath,
  eventWhen,
  messageCount,
  parseCrossLink,
  parseCrossLinkPath,
} from "@/chat/cross-link";

describe("parseCrossLink", () => {
  test("reads a mail thread link on any Avazal host", () => {
    expect(
      parseCrossLink("https://www.avazal.com/?tab=all&thread=thr_harbor")
    ).toEqual({ kind: "mail-thread", threadId: "thr_harbor" });
    expect(parseCrossLink("https://app.avazal.com/inbox?thread=t1")).toEqual({
      kind: "mail-thread",
      threadId: "t1",
    });
  });

  test("reads a calendar event link with its day", () => {
    expect(
      parseCrossLink(
        "https://avazal.com/calendar?date=2026-10-22&view=day&event=evt_harbor"
      )
    ).toEqual({
      kind: "calendar-event",
      date: { year: 2026, month: 10, day: 22 },
      eventId: "evt_harbor",
    });
  });

  test("accepts the current host and rejects other hosts", () => {
    expect(
      parseCrossLink("http://localhost:3013/?thread=t9", "localhost:3013")
    ).toEqual({ kind: "mail-thread", threadId: "t9" });
    expect(parseCrossLink("http://localhost:3013/?thread=t9")).toBeNull();
    expect(parseCrossLink("https://mail.google.com/?thread=t9")).toBeNull();
  });

  test("ignores Avazal links that point at no thread or event", () => {
    expect(parseCrossLink("https://www.avazal.com/?tab=all")).toBeNull();
    expect(
      parseCrossLink("https://www.avazal.com/?compose=new&thread=t1")
    ).toBeNull();
    expect(
      parseCrossLink("https://www.avazal.com/calendar?date=2026-10-22")
    ).toBeNull();
    expect(
      parseCrossLink("https://www.avazal.com/calendar?date=2026-02-31&event=e")
    ).toBeNull();
    expect(parseCrossLink("https://www.avazal.com/chat?thread=t1")).toBeNull();
    expect(parseCrossLink("not a url")).toBeNull();
  });
});

describe("cross link path", () => {
  test("round-trips both kinds through the app path the chat pane stores", () => {
    const event = {
      kind: "calendar-event",
      date: { year: 2026, month: 10, day: 22 },
      eventId: "evt:with:colons",
    } as const;
    expect(crossLinkPath(event)).toBe(
      "/calendar?date=2026-10-22&event=evt%3Awith%3Acolons&view=day"
    );
    expect(parseCrossLinkPath(crossLinkPath(event))).toEqual(event);
    expect(crossLinkPath({ kind: "mail-thread", threadId: "t1" })).toBe(
      "/?thread=t1"
    );
    expect(parseCrossLinkPath("/?thread=t1")).toEqual({
      kind: "mail-thread",
      threadId: "t1",
    });
  });

  test("drops paths that point at no thread or event", () => {
    expect(parseCrossLinkPath("/calendar?date=tomorrow&event=e1")).toBeNull();
    expect(parseCrossLinkPath("/?thread=")).toBeNull();
    expect(parseCrossLinkPath("https://www.avazal.com/?thread=t1")).toBeNull();
    expect(parseCrossLinkPath(3)).toBeNull();
  });
});

describe("pill details", () => {
  test("counts messages", () => {
    expect(messageCount(1)).toBe("1 message");
    expect(messageCount(3)).toBe("3 messages");
  });

  test("shows the weekday and time of an event", () => {
    expect(
      eventWhen(
        {
          time: {
            _tag: "Timed",
            start: new Date("2026-10-22T13:00:00Z"),
            end: new Date("2026-10-22T14:00:00Z"),
            timeZone: "Europe/London",
          },
        },
        "Europe/London"
      )
    ).toBe("Thu 2:00 PM");
    expect(
      eventWhen(
        {
          time: {
            _tag: "AllDay",
            startDate: CalendarDate.make("2026-10-23"),
            endDate: CalendarDate.make("2026-10-24"),
          },
        },
        "Europe/London"
      )
    ).toBe("Fri all day");
  });
});
