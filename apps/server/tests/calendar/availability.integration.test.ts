import { expect } from "bun:test";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { DAY, HOUR, MINUTE } from "@avazal/scheduling/domain/interval";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { ApiHarness, apiClient } from "../api-client";
import {
  connectWithCalendar,
  signUpWithSession,
} from "../worker/worker-harness";

const PATH = "/v1/scheduling/suggest";
const COWORKER = "cy@example.com";
const MISSING_COWORKER = "gone@example.com";
const EXTERNAL = "zed@other.test";

const nextMonday = () => {
  const now = new Date();
  const midnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate()
  );
  return midnight + ((8 - now.getUTCDay()) % 7 || 7) * DAY;
};

const iso = (millis: number) => new Date(millis).toISOString();
const isoDate = (millis: number) => iso(millis).slice(0, 10);

interface Range {
  readonly end: string;
  readonly start: string;
}

const connected = (slug: string) =>
  Effect.flatMap(connectWithCalendar(slug), ({ session }) =>
    apiClient(session)
  );

const suggest = (
  client: Effect.Effect.Success<ReturnType<typeof apiClient>>,
  body: unknown
) => client(PATH, { method: "POST", body: JSON.stringify(body) });

it.live(ApiHarness, 60_000)("availability", (it) => {
  it.effect(
    "suggests slots around local events and coworkers, and reports who it could not check",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const monday = nextMonday();
        const at = (day: number, hour: number) =>
          monday + day * DAY + hour * HOUR;
        yield* fake.calendar.addEvent(fake.emailAddress, {
          summary: "Standup",
          start: { dateTime: iso(at(0, 10)) },
          end: { dateTime: iso(at(0, 11)) },
        });
        yield* fake.calendar.addEvent(fake.emailAddress, {
          summary: "Lunch, shown as free",
          transparency: "transparent",
          start: { dateTime: iso(at(0, 13)) },
          end: { dateTime: iso(at(0, 14)) },
        });
        yield* fake.calendar.addEvent(fake.emailAddress, {
          summary: "Away",
          eventType: "outOfOffice",
          start: { date: isoDate(at(2, 0)) },
          end: { date: isoDate(at(3, 0)) },
        });
        yield* fake.calendar.addCalendar({
          id: COWORKER,
          summary: "Cy",
          timeZone: "UTC",
        });
        yield* fake.calendar.addEvent(COWORKER, {
          summary: "Offsite",
          start: { dateTime: iso(at(3, 9)) },
          end: { dateTime: iso(at(3, 17)) },
        });
        const client = yield* connected("avail");
        const before = (yield* fake.requests()).length;

        const response = yield* suggest(client, {
          window: { start: iso(monday), end: iso(at(5, 0)) },
          durationMinutes: 30,
          excludedDays: ["tuesday"],
          attendees: [COWORKER, EXTERNAL, MISSING_COWORKER],
        });

        expect(response.status).toBe(200);
        const slots = response.body.slots as Range[];
        expect(slots.length).toBe(3);
        for (const slot of slots) {
          const start = Date.parse(slot.start);
          const day = Math.floor((start - monday) / DAY);
          expect(Date.parse(slot.end) - start).toBe(30 * MINUTE);
          expect([0, 4]).toContain(day);
          expect(new Date(start).getUTCHours()).toBeGreaterThanOrEqual(9);
          expect(Date.parse(slot.end)).toBeLessThanOrEqual(at(day, 17));
          const clear =
            Date.parse(slot.end) <= at(0, 10) - 10 * MINUTE ||
            start >= at(0, 11) + 10 * MINUTE;
          expect(day !== 0 || clear).toBe(true);
        }
        expect(
          (response.body.rejected as { interval: Range; reason: string }[])
            .filter(({ reason }) => reason === "busy")
            .map(({ interval }) => [interval.start, interval.end])
        ).toEqual([
          [iso(at(0, 10)), iso(at(0, 11))],
          [iso(at(2, 9)), iso(at(2, 17))],
          [iso(at(3, 9)), iso(at(3, 17))],
        ]);
        expect(response.body.unknownAttendees).toEqual([
          EXTERNAL,
          MISSING_COWORKER,
        ]);
        const freeBusyCalls = (yield* fake.requests())
          .slice(before)
          .filter(({ path }) => path.endsWith("/freeBusy"));
        expect(freeBusyCalls.length).toBe(1);
      }).pipe(Effect.scoped)
  );

  it.effect("rejects a backwards window and one longer than 31 days", () =>
    Effect.gen(function* () {
      const client = yield* apiClient(yield* signUpWithSession("avail-bad"));
      const monday = nextMonday();
      const backwards = yield* suggest(client, {
        window: { start: iso(monday + DAY), end: iso(monday) },
        durationMinutes: 30,
      });
      const long = yield* suggest(client, {
        window: { start: iso(monday), end: iso(monday + 40 * DAY) },
        durationMinutes: 30,
      });
      expect([backwards.status, long.status]).toEqual([400, 400]);
    }).pipe(Effect.scoped)
  );
});
