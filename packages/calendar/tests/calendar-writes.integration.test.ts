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

const hold = {
  id: "avhold00000000000000000000a1",
  summary: "Hold. Intro call",
  start: new Date("2026-04-16T14:00:00Z"),
  end: new Date("2026-04-16T14:30:00Z"),
  transparency: "transparent",
  holdId: "hold_a1",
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
    "inserting the same event id twice leaves one event",
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW);
      const { accountId } = yield* connectAccount("cal-write");
      const calendarId = (yield* GmailFake).emailAddress;
      const google = yield* CalendarProvider;
      const first = yield* google.insertEvent(accountId, calendarId, hold);
      const again = yield* google.insertEvent(accountId, calendarId, hold);
      expect(again).toEqual(first);
      const page = yield* listed(accountId, calendarId);
      expect(page.items.map((item) => item.id)).toEqual([hold.id]);
      expect(page.items[0]?.transparency).toBe("transparent");
      expect(page.items[0]?.extendedProperties?.private?.avazalHoldId).toBe(
        "hold_a1"
      );
    })
  );

  test(
    "patch and delete need the current etag",
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW);
      const { accountId } = yield* connectAccount("cal-write-etag");
      const calendarId = (yield* GmailFake).emailAddress;
      const google = yield* CalendarProvider;
      const written = yield* google.insertEvent(accountId, calendarId, hold);
      const patched = yield* google.patchEvent(accountId, calendarId, written, {
        transparency: "opaque",
      });
      const stale = yield* google
        .deleteEvent(accountId, calendarId, written)
        .pipe(Effect.flip);
      expect(stale._tag).toBe("EventChanged");
      yield* google.deleteEvent(accountId, calendarId, patched);
      yield* google.deleteEvent(accountId, calendarId, patched);
      const page = yield* listed(accountId, calendarId);
      expect(page.items.filter((item) => item.status !== "cancelled")).toEqual(
        []
      );
    })
  );
});
