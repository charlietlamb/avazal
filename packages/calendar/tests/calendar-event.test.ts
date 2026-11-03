import { describe, expect, test } from "bun:test";
import { changeOf, decodeGoogleEvent } from "../src/domain/calendar-event";

const timed = {
  start: { dateTime: "2026-04-14T09:00:00Z" },
  end: { dateTime: "2026-04-14T10:00:00Z" },
};

const change = (item: unknown) => changeOf(decodeGoogleEvent(item), "UTC");

describe("changeOf", () => {
  test("a cancelled stub removes the event", () => {
    expect(change({ id: "e1", status: "cancelled" })).toEqual({
      _tag: "Removed",
      googleId: "e1",
    });
  });

  test("private and confidential events are marked private", () => {
    const privacy = (visibility?: string) => {
      const result = change({ id: "e9", visibility, ...timed });
      return result._tag === "Upsert" && result.event.private;
    };
    expect([
      privacy("private"),
      privacy("confidential"),
      privacy("default"),
      privacy(),
    ]).toEqual([true, true, false, false]);
  });

  test("a full event keeps title, people, link and the update time", () => {
    expect(
      change({
        id: "e2",
        etag: '"3"',
        status: "confirmed",
        summary: "Sync with Ben",
        description: "  Agenda: pilot scope  ",
        updated: "2026-04-01T12:00:00.000Z",
        recurringEventId: "series",
        hangoutLink: "https://meet.google.com/abc-defg-hij",
        organizer: { email: "ben@example.com" },
        attendees: [
          {
            email: "ben@example.com",
            displayName: "Ben",
            responseStatus: "accepted",
            organizer: true,
          },
          { email: "me@example.com", self: true },
        ],
        ...timed,
      })
    ).toEqual({
      _tag: "Upsert",
      event: {
        googleId: "e2",
        etag: '"3"',
        status: "confirmed",
        title: "Sync with Ben",
        description: "Agenda: pilot scope",
        time: {
          _tag: "Timed",
          start: new Date("2026-04-14T09:00:00Z"),
          end: new Date("2026-04-14T10:00:00Z"),
          timeZone: "UTC",
        },
        kind: "default",
        availability: "busy",
        holdId: null,
        private: false,
        organizer: "ben@example.com",
        recurringEventId: "series",
        meetingLink: "https://meet.google.com/abc-defg-hij",
        remoteUpdatedAt: new Date("2026-04-01T12:00:00.000Z"),
        attendees: [
          {
            email: "ben@example.com",
            name: "Ben",
            responseStatus: "accepted",
            self: false,
            organizer: true,
          },
          {
            email: "me@example.com",
            name: null,
            responseStatus: "needsAction",
            self: true,
            organizer: false,
          },
        ],
      },
    });
  });

  test("transparency, event type and the hold marker set kind and availability", () => {
    const shape = (item: object) => {
      const result = change({ id: "e", ...timed, ...item });
      return result._tag === "Upsert"
        ? [result.event.kind, result.event.availability, result.event.holdId]
        : result;
    };

    expect([
      shape({ transparency: "transparent" }),
      shape({ eventType: "outOfOffice" }),
      shape({ eventType: "focusTime" }),
      shape({ eventType: "workingLocation", transparency: "transparent" }),
      shape({
        transparency: "transparent",
        extendedProperties: { private: { avazalHoldId: "hold-1" } },
      }),
      shape({ eventType: "birthday" }),
    ]).toEqual([
      ["default", "free", null],
      ["outOfOffice", "busy", null],
      ["focusTime", "busy", null],
      ["workingLocation", "free", null],
      ["avazalHold", "free", "hold-1"],
      ["default", "busy", null],
    ]);
  });

  test("a video entry point counts as the meeting link", () => {
    const result = change({
      id: "e3",
      ...timed,
      conferenceData: {
        entryPoints: [
          { entryPointType: "phone", uri: "tel:+1" },
          { entryPointType: "video", uri: "https://zoom.us/j/1" },
        ],
      },
    });

    expect(result._tag === "Upsert" && result.event.meetingLink).toBe(
      "https://zoom.us/j/1"
    );
  });

  test("an event without usable times is removed rather than stored", () => {
    expect(change({ id: "e4", start: {}, end: {} })).toEqual({
      _tag: "Removed",
      googleId: "e4",
    });
  });
});
