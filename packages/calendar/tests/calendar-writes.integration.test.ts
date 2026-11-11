import { describe, expect } from "bun:test";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import type { MailAccountId } from "@avazal/schema/mail/events";
import { it } from "@avazal/testing/effect-test";
import { Effect, type Layer, Option, TestClock } from "effect";
import { CalendarProvider } from "../src/ports/calendar-provider";
import { CalendarHarness, connectAccount } from "./calendar-harness";

const NOW = Date.parse("2026-04-15T12:00:00Z");

const test = (
  name: string,
  body: Effect.Effect<
    void,
    unknown,
    Layer.Layer.Success<typeof CalendarHarness>
  >
) => it.effect(name, () => body.pipe(Effect.provide(CalendarHarness)));

const meeting = {
  id: "avmeeting0000000000000000a1",
  summary: "Intro call",
  start: new Date("2026-04-16T14:00:00Z"),
  end: new Date("2026-04-16T14:30:00Z"),
  attendees: ["maya@fund.example"],
} as const;

const listed = (accountId: MailAccountId, calendarId: string) =>
  Effect.flatMap(CalendarProvider, (google) =>
    google.events(
      accountId,
      calendarId,
      {
        _tag: "Window",
        timeMin: new Date("2026-04-16T00:00:00Z"),
        timeMax: new Date("2026-04-17T00:00:00Z"),
      },
      Option.none()
    )
  );

describe("CalendarProvider writes over the Google fake", () => {
  test(
    "inserting the same meeting twice leaves one event and sends one invite",
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW);
      const { accountId } = yield* connectAccount("cal-write");
      const fake = yield* GmailFake;
      const calendarId = fake.emailAddress;
      const google = yield* CalendarProvider;
      const first = yield* google.insertMeeting(accountId, calendarId, meeting);
      const again = yield* google.insertMeeting(accountId, calendarId, meeting);
      expect(again).toEqual(first);
      const page = yield* listed(accountId, calendarId);
      expect(page.items.map((item) => item.id)).toEqual([meeting.id]);
      expect(page.items[0]?.hangoutLink).toBeDefined();
      expect(yield* fake.calendar.invites()).toEqual([
        { eventId: meeting.id, attendees: ["maya@fund.example"] },
      ]);
    })
  );
});
