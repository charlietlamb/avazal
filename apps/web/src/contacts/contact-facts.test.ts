import { describe, expect, test } from "bun:test";
import { contactFacts, contactRole } from "@/contacts/contact-facts";

const NOW = new Date("2026-10-21T12:00:00.000Z");
const UTC = "UTC";

describe("contactRole", () => {
  test("joins title and company and drops what is missing", () => {
    expect(contactRole({ title: "CTO", company: "Acme" })).toBe("CTO · Acme");
    expect(contactRole({ title: null, company: "Acme" })).toBe("Acme");
    expect(contactRole({ title: null, company: null })).toBeNull();
  });
});

describe("contactFacts", () => {
  test("says how fast they reply, when you last met and when you meet next", () => {
    expect(
      contactFacts(
        {
          typicalReplyHours: 22,
          lastMetAt: new Date("2026-10-14T15:00:00.000Z"),
          nextMeetingAt: new Date("2026-10-21T16:30:00.000Z"),
        },
        NOW,
        UTC
      )
    ).toEqual([
      "Usually replies within a day",
      "Last met 14 Oct",
      "Next meeting Today 4:30 PM",
    ]);
  });

  test("is empty for someone you only emailed once", () => {
    expect(
      contactFacts(
        { typicalReplyHours: null, lastMetAt: null, nextMeetingAt: null },
        NOW,
        UTC
      )
    ).toEqual([]);
  });
});
