import { describe, expect, test } from "bun:test";
import { otherPeople } from "../src/domain/other-people";

const attendee = (email: string, self = false) => ({
  email,
  name: null,
  responseStatus: "needsAction" as const,
  self,
  organizer: false,
});

describe("otherPeople", () => {
  test("leaves out the viewer and an organizer who is the viewer", () => {
    expect(
      otherPeople({
        organizer: "me@acme.test",
        attendees: [
          attendee("me@acme.test", true),
          attendee("maya@fund.example"),
          attendee("ben@acme.test"),
        ],
      })
    ).toEqual(["maya@fund.example", "ben@acme.test"]);
  });

  test("puts another organizer first, once", () => {
    expect(
      otherPeople({
        organizer: "maya@fund.example",
        attendees: [
          attendee("me@acme.test", true),
          attendee("ben@acme.test"),
          attendee("maya@fund.example"),
        ],
      })
    ).toEqual(["maya@fund.example", "ben@acme.test"]);
  });

  test("keeps attendees when there is no organizer", () => {
    expect(
      otherPeople({ organizer: null, attendees: [attendee("ben@acme.test")] })
    ).toEqual(["ben@acme.test"]);
  });
});
