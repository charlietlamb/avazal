import { expect } from "bun:test";
import { CalendarSync } from "@avazal/calendar/services/calendar-sync";
import { Database } from "@avazal/db/client";
import { mailAccount } from "@avazal/db/schema";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { ApiHarness, apiClient } from "../api-client";
import {
  connectWithSession,
  signUpWithSession,
} from "../worker/worker-harness";

const TEAM = "team@acme.test";
const LOS_ANGELES = "America/Los_Angeles";
// Thursday 29 October 2026, midnight to midnight in Los Angeles.
const RANGE = "from=2026-10-29T07:00:00Z&to=2026-10-30T07:00:00Z";
const WEEK_EVENTS = 200;
const SAMPLES = 60;
const P95_BUDGET_MS = 40;
const WEEK_MS = 7 * 86_400_000;
// Monday 9 November 2026, midnight in Los Angeles.
const WEEK_START = Date.parse("2026-11-09T08:00:00Z");
const WEEK_RANGE = `from=${new Date(WEEK_START).toISOString()}&to=${new Date(WEEK_START + WEEK_MS).toISOString()}`;

const connectCalendar = (slug: string) =>
  Effect.gen(function* () {
    const { accountId, session } = yield* connectWithSession(slug);
    const db = yield* Database;
    yield* Effect.promise(() =>
      db
        .update(mailAccount)
        .set({ status: "Live" })
        .where(eq(mailAccount.id, accountId))
    );
    yield* (yield* CalendarSync).backfill(accountId);
    return { accountId, call: yield* apiClient(session) };
  });

const seed = Effect.gen(function* () {
  const fake = yield* GmailFake;
  yield* fake.calendar.addCalendar({ id: TEAM, summary: "Team" });
  const owner = fake.emailAddress;
  yield* fake.calendar.addEvent(owner, {
    summary: "Standup",
    start: { dateTime: "2026-10-29T16:00:00Z" },
    end: { dateTime: "2026-10-29T16:30:00Z" },
  });
  yield* fake.calendar.addEvent(owner, {
    summary: "Ben out",
    eventType: "outOfOffice",
    start: { date: "2026-10-29" },
    end: { date: "2026-10-30" },
  });
  // 23:30 on Thursday in Los Angeles, already Friday in UTC.
  yield* fake.calendar.addEvent(owner, {
    summary: "Late call",
    start: { dateTime: "2026-10-30T06:30:00Z" },
    end: { dateTime: "2026-10-30T06:45:00Z" },
  });
  // Wednesday evening in Los Angeles, Thursday in UTC: outside the range.
  yield* fake.calendar.addEvent(owner, {
    summary: "Wednesday dinner",
    start: { dateTime: "2026-10-29T03:00:00Z" },
    end: { dateTime: "2026-10-29T04:00:00Z" },
  });
  yield* fake.calendar.addEvent(TEAM, {
    summary: "Team sync",
    start: { dateTime: "2026-10-29T17:00:00Z" },
    end: { dateTime: "2026-10-29T18:00:00Z" },
  });
});

interface EventBody {
  readonly calendarId: string;
  readonly title: string;
}

interface CalendarBody {
  readonly googleId: string;
  readonly id: string;
  readonly selected: boolean;
}

it.live(ApiHarness, 60_000)("calendar api", (it) => {
  it.effect(
    "lists the viewer's events in their time zone order, hides unselected calendars and never leaks another account",
    () =>
      Effect.gen(function* () {
        yield* seed;
        const { call } = yield* connectCalendar("cal-api");
        const stranger = yield* apiClient(
          yield* signUpWithSession("cal-api-stranger")
        );

        const calendars = yield* call("/v1/calendar/calendars");
        expect(calendars.status).toBe(200);
        const ids = (calendars.body as CalendarBody[]).map(({ id }) => id);
        expect(ids).toHaveLength(2);

        const listed = yield* call(
          `/v1/calendar/events?${RANGE}&timeZone=${LOS_ANGELES}`
        );
        expect(listed.status).toBe(200);
        const events = listed.body as EventBody[];
        expect(events.map(({ title }) => title)).toEqual([
          "Ben out",
          "Standup",
          "Team sync",
          "Late call",
        ]);
        expect(events.every(({ calendarId }) => ids.includes(calendarId))).toBe(
          true
        );
        expect(events[0]).toMatchObject({
          kind: "outOfOffice",
          time: {
            _tag: "AllDay",
            startDate: "2026-10-29",
            endDate: "2026-10-30",
          },
        });

        const team = (calendars.body as CalendarBody[]).find(
          ({ googleId }) => googleId === TEAM
        );
        const hidden = yield* call("/v1/calendar/calendars/selection", {
          method: "PUT",
          body: JSON.stringify({
            calendarIds: ids.filter((id) => id !== team?.id),
          }),
        });
        expect(hidden.status).toBe(200);
        expect(
          (hidden.body as CalendarBody[]).map(({ googleId, selected }) => [
            googleId,
            selected,
          ])
        ).toContainEqual([TEAM, false]);

        const after = yield* call(
          `/v1/calendar/events?${RANGE}&timeZone=${LOS_ANGELES}`
        );
        expect((after.body as EventBody[]).map(({ title }) => title)).toEqual([
          "Ben out",
          "Standup",
          "Late call",
        ]);

        const grab = yield* stranger("/v1/calendar/calendars/selection", {
          method: "PUT",
          body: JSON.stringify({ calendarIds: [] }),
        });
        expect([grab.status, grab.body]).toEqual([200, []]);
        expect(
          ((yield* call("/v1/calendar/calendars")).body as CalendarBody[]).map(
            ({ selected }) => selected
          )
        ).toContain(true);
        expect((yield* stranger(`/v1/calendar/events?${RANGE}`)).body).toEqual(
          []
        );
        expect((yield* stranger("/v1/calendar/calendars")).body).toEqual([]);

        const backwards = yield* call(
          "/v1/calendar/events?from=2026-10-30T00:00:00Z&to=2026-10-29T00:00:00Z"
        );
        expect(backwards.status).toBe(400);
      }).pipe(Effect.scoped)
  );
});

it.live(ApiHarness, 60_000)("calendar event detail", (it) => {
  it.effect(
    "shapes the viewer's event with its calendar and people, and hides it from others",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        yield* fake.calendar.addEvent(fake.emailAddress, {
          summary: "Pilot review",
          description: "Walk through the pilot numbers",
          start: { dateTime: "2026-10-29T16:00:00Z" },
          end: { dateTime: "2026-10-29T17:00:00Z" },
          attendees: [
            { email: fake.emailAddress, self: true, organizer: true },
            { email: "maya@fund.example", responseStatus: "accepted" },
          ],
        });
        const { call } = yield* connectCalendar("cal-detail");
        const stranger = yield* apiClient(
          yield* signUpWithSession("cal-detail-stranger")
        );
        const [event] = (yield* call(
          `/v1/calendar/events?${RANGE}&timeZone=${LOS_ANGELES}`
        )).body as (EventBody & { readonly id: string })[];

        const detail = yield* call(`/v1/calendar/events/${event?.id}`);

        expect(detail.status).toBe(200);
        expect(detail.body).toMatchObject({
          id: event?.id,
          title: "Pilot review",
          calendar: { summary: fake.emailAddress, color: null },
          organizer: fake.emailAddress,
          attendees: [
            { email: fake.emailAddress, self: true },
            { email: "maya@fund.example", self: false },
          ],
          description: "Walk through the pilot numbers",
          recurring: false,
          thread: null,
        });
        expect(
          [
            yield* stranger(`/v1/calendar/events/${event?.id}`),
            yield* call("/v1/calendar/events/not-an-event"),
          ].map(({ status }) => status)
        ).toEqual([404, 404]);
      }).pipe(Effect.scoped)
  );
});

it.live(ApiHarness, 60_000)("calendar api under load", (it) => {
  it.effect(
    `answers a week of ${WEEK_EVENTS} events inside ${P95_BUDGET_MS}ms at p95`,
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        for (let i = 0; i < WEEK_EVENTS; i++) {
          const start = WEEK_START + i * (WEEK_MS / WEEK_EVENTS);
          yield* fake.calendar.addEvent(fake.emailAddress, {
            summary: `Busy ${i}`,
            start: { dateTime: new Date(start).toISOString() },
            end: { dateTime: new Date(start + 30 * 60_000).toISOString() },
          });
        }
        const { call } = yield* connectCalendar("cal-api-perf");
        const week = `/v1/calendar/events?${WEEK_RANGE}&timeZone=${LOS_ANGELES}`;
        const first = yield* call(week);
        expect((first.body as EventBody[]).length).toBe(WEEK_EVENTS);
        const timings: number[] = [];
        for (let i = 0; i < SAMPLES; i++) {
          const started = performance.now();
          expect((yield* call(week)).status).toBe(200);
          timings.push(performance.now() - started);
        }
        timings.sort((a, b) => a - b);
        const p95 = timings[Math.ceil(SAMPLES * 0.95) - 1] ?? 0;
        yield* Effect.logInfo("calendar events p95").pipe(
          Effect.annotateLogs({
            events: WEEK_EVENTS,
            p50Ms: (timings[SAMPLES / 2] ?? 0).toFixed(1),
            p95Ms: p95.toFixed(1),
          })
        );
        expect(p95).toBeLessThan(P95_BUDGET_MS);
      }).pipe(Effect.scoped)
  );
});
