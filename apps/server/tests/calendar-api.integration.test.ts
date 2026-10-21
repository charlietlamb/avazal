import { expect } from "bun:test";
import { CalendarSync } from "@avazal/calendar/calendar-sync";
import { Database } from "@avazal/db/client";
import { mailAccount } from "@avazal/db/schema";
import { GmailFake } from "@avazal/gmail-fake";
import { it } from "@avazal/testing/effect-test";
import { eq } from "drizzle-orm";
import { Effect } from "effect";
import { ApiHarness, apiClient } from "./api-client";
import { connectWithSession, signUpWithSession } from "./worker-harness";

const TEAM = "team@acme.test";
const LOS_ANGELES = "America/Los_Angeles";
// Thursday 29 October 2026, midnight to midnight in Los Angeles.
const RANGE = "from=2026-10-29T07:00:00Z&to=2026-10-30T07:00:00Z";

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
