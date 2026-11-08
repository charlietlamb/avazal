import { describe, expect, test } from "bun:test";
import {
  forwardBody,
  forwardSubject,
} from "../../src/domain/compose/forward-message";

describe("forwardSubject", () => {
  test("prefixes once", () => {
    expect([
      forwardSubject("Pilot contract redlines"),
      forwardSubject("  Fwd: Pilot contract redlines "),
      forwardSubject("FW: Pilot"),
      forwardSubject(""),
    ]).toEqual([
      "Fwd: Pilot contract redlines",
      "Fwd: Pilot contract redlines",
      "FW: Pilot",
      "Fwd: ",
    ]);
  });
});

describe("forwardBody", () => {
  test("quotes the original under a forwarded header in the reader's zone", () => {
    expect(
      forwardBody(
        {
          from: "Maya Chen <maya@fund.example>",
          to: "Charlie Lamb <charlie@avazal.test>",
          cc: "Sam <sam@avazal.test>",
          sentAt: new Date("2026-10-19T08:30:00Z"),
          subject: "Signed term sheet",
          text: "Signed copy attached.\n\nMaya\n\n",
        },
        "Europe/London"
      )
    ).toBe(
      [
        "",
        "",
        "---------- Forwarded message ---------",
        "From: Maya Chen <maya@fund.example>",
        "Date: Oct 19, 2026 at 9:30 AM",
        "Subject: Signed term sheet",
        "To: Charlie Lamb <charlie@avazal.test>",
        "Cc: Sam <sam@avazal.test>",
        "",
        "Signed copy attached.\n\nMaya",
      ].join("\n")
    );
  });

  test("an unknown zone falls back to UTC", () => {
    const body = forwardBody(
      {
        from: "a@example.com",
        to: "b@example.com",
        cc: "",
        sentAt: new Date("2026-10-19T08:30:00Z"),
        subject: "Hi",
        text: "Hello",
      },
      "Mars/Olympus"
    );
    expect(body.split("\n").slice(3, 7)).toEqual([
      "From: a@example.com",
      "Date: Oct 19, 2026 at 8:30 AM",
      "Subject: Hi",
      "To: b@example.com",
    ]);
  });
});
