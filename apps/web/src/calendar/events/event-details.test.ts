import { describe, expect, test } from "bun:test";
import type { Attendee } from "@avazal/schema/calendar/calendar";
import {
  eventWhen,
  guestStatusLabel,
  guestSummary,
  meetingLinkOf,
  noteParts,
  plainNotes,
  responseLabel,
  selfInvitee,
} from "@/calendar/events/event-details";

const guest = (
  email: string,
  responseStatus: Attendee["responseStatus"]
): Attendee => ({
  email,
  name: null,
  responseStatus,
  self: false,
  organizer: false,
});

describe("event details", () => {
  test("describes a timed event with its length and repeat", () => {
    expect(
      eventWhen(
        {
          recurring: true,
          time: {
            _tag: "Timed",
            start: new Date("2026-10-26T21:00:00Z"),
            end: new Date("2026-10-26T22:30:00Z"),
            timeZone: "UTC",
          },
        },
        "UTC"
      )
    ).toBe("Mon 26 Oct · 21:00 – 22:30 · 1 hr 30 min · Repeats");
  });

  test("summarises who is coming", () => {
    expect(
      guestSummary([
        guest("a@x.co", "accepted"),
        guest("b@x.co", "accepted"),
        guest("c@x.co", "needsAction"),
      ])
    ).toEqual({ title: "3 guests", detail: "2 yes, 1 awaiting" });
    expect(
      [[], [guest("a@x.co", "declined")]].map(
        (attendees) => guestSummary(attendees).title
      )
    ).toEqual(["0 guests", "1 guest"]);
  });

  test("labels responses", () => {
    expect(responseLabel("accepted")).toBe("Going");
    expect(responseLabel("needsAction")).toBe("RSVP");
  });

  test("turns Google's HTML notes into plain text", () => {
    expect(
      plainNotes(
        "Bring the doc<br>Agenda: <b>scope</b> &amp; dates<br><br><br>"
      )
    ).toBe("Bring the doc\nAgenda: scope & dates");
  });

  test("plain notes decode the six common entities exactly as before", () => {
    expect(
      [
        "a &amp; b &lt;c&gt; &quot;d&quot; &#39;e&#39;",
        "x&nbsp;y",
        "&amp;nbsp; &amp;amp;",
        "&AMP; &unknown; & alone",
        "<p>One</p><div>Two</div><ul><li>Three</li></ul>",
      ].map(plainNotes)
    ).toEqual([
      "a & b <c> \"d\" 'e'",
      "x y",
      "&nbsp; &amp;",
      "& &unknown; & alone",
      "One\nTwo\nThree",
    ]);
  });

  test("plain notes decode typographic and numeric entities", () => {
    expect(plainNotes("It&rsquo;s here&hellip; &#8212; &#x2019;")).toBe(
      "It\u2019s here\u2026 \u2014 \u2019"
    );
  });

  test("finds a video link in the notes when Google has none", () => {
    expect(
      meetingLinkOf({
        meetingLink: null,
        description:
          "Where:\nhttps://app.cal.com/video/abc123\nNeed to reschedule?",
      })
    ).toBe("https://app.cal.com/video/abc123");
    expect(
      meetingLinkOf({ meetingLink: null, description: "Lunch at noon" })
    ).toBeNull();
  });

  test("splits notes into text and links", () => {
    expect(noteParts("See https://x.co/a now")).toEqual([
      { text: "See ", link: false },
      { text: "https://x.co/a", link: true },
      { text: " now", link: false },
    ]);
  });
});

describe("guests", () => {
  test("labels every RSVP state the guest list shows", () => {
    expect(
      (["declined", "tentative", "needsAction"] as const).map(guestStatusLabel)
    ).toEqual(["Not going", "Maybe", "Awaiting"]);
  });

  test("finds the viewer only when invited rather than organising", () => {
    const me = { ...guest("me@example.com", "needsAction"), self: true };
    expect(selfInvitee([guest("a@example.com", "accepted"), me])).toBe(me);
    expect(selfInvitee([{ ...me, organizer: true }])).toBeUndefined();
  });
});
