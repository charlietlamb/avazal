import { describe, expect, test } from "bun:test";
import { Effect, TestClock, TestContext } from "effect";
import { GmailFake, GmailFakeLive } from "../../src/gmail/gmail-fake";

const CALENDAR = "owner@example.com";

const run = (body: Effect.Effect<void, never, GmailFake>) =>
  Effect.runPromise(
    body.pipe(
      Effect.provide(GmailFakeLive),
      Effect.provide(TestContext.TestContext)
    )
  );

const call = (url: string, init?: RequestInit) =>
  Effect.promise(async () => {
    const response = await fetch(url, init);
    const text = await response.text();
    return {
      status: response.status,
      body: text === "" ? undefined : JSON.parse(text),
    };
  });

const authorized = Effect.gen(function* () {
  const fake = yield* GmailFake;
  const { body } = yield* call(fake.tokenUrl, {
    method: "POST",
    body: new URLSearchParams({ grant_type: "authorization_code", code: "c" }),
  });
  const authorization = `Bearer ${body.access_token}`;
  const api = `${fake.baseUrl}/calendar/v3`;
  return {
    get: (path: string) =>
      call(`${api}${path}`, { headers: { authorization } }),
    send: (
      method: string,
      path: string,
      body: unknown,
      headers: Record<string, string> = {}
    ) =>
      call(`${api}${path}`, {
        method,
        headers: {
          authorization,
          "content-type": "application/json",
          ...headers,
        },
        body: JSON.stringify(body),
      }),
  };
});

const events = `/calendars/${encodeURIComponent(CALENDAR)}/events`;

const standup = {
  summary: "Standup",
  start: { dateTime: "2026-03-26T09:00:00Z", timeZone: "Europe/London" },
  end: { dateTime: "2026-03-26T09:30:00Z", timeZone: "Europe/London" },
};

const webhook = Effect.gen(function* () {
  const received: Record<string, string | null>[] = [];
  const server = yield* Effect.acquireRelease(
    Effect.sync(() =>
      Bun.serve({
        hostname: "127.0.0.1",
        port: 0,
        fetch: (request) => {
          received.push({
            channel: request.headers.get("x-goog-channel-id"),
            token: request.headers.get("x-goog-channel-token"),
            state: request.headers.get("x-goog-resource-state"),
            message: request.headers.get("x-goog-message-number"),
          });
          return new Response(null, { status: 200 });
        },
      })
    ),
    (hook) => Effect.promise(() => hook.stop(true))
  );
  return {
    address: `http://127.0.0.1:${server.port}/webhooks/calendar`,
    received,
  };
});

describe("Google Calendar fake", () => {
  test("calendarList returns the primary calendar", () =>
    run(
      Effect.gen(function* () {
        const api = yield* authorized;
        expect(yield* api.get("/users/me/calendarList")).toEqual({
          status: 200,
          body: {
            kind: "calendar#calendarList",
            items: [
              {
                kind: "calendar#calendarListEntry",
                id: CALENDAR,
                summary: CALENDAR,
                timeZone: "UTC",
                accessRole: "owner",
                primary: true,
                selected: true,
              },
            ],
          },
        });
      })
    ));

  test("events.list returns nextSyncToken only on the last page", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const api = yield* authorized;
        for (const day of ["24", "25", "26"]) {
          yield* fake.calendar.addEvent(CALENDAR, {
            summary: `Day ${day}`,
            start: { dateTime: `2026-03-${day}T09:00:00Z` },
            end: { dateTime: `2026-03-${day}T10:00:00Z` },
          });
        }
        const first = yield* api.get(
          `${events}?singleEvents=true&maxResults=2`
        );
        const last = yield* api.get(
          `${events}?singleEvents=true&maxResults=2&pageToken=${first.body.nextPageToken}`
        );

        expect([
          first.body.items.map((item: { summary: string }) => item.summary),
          first.body.nextPageToken,
          first.body.nextSyncToken,
        ]).toEqual([["Day 24", "Day 25"], expect.any(String), undefined]);
        expect([
          last.body.items.map((item: { summary: string }) => item.summary),
          last.body.nextPageToken,
          typeof last.body.nextSyncToken,
        ]).toEqual([["Day 26"], undefined, "string"]);
      })
    ));

  test("an incremental list returns exactly the event added since the token", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const api = yield* authorized;
        yield* fake.calendar.addEvent(CALENDAR, standup);
        const full = yield* api.get(`${events}?singleEvents=true`);
        const added = yield* fake.calendar.addEvent(CALENDAR, {
          summary: "Lunch with Ben",
          start: { dateTime: "2026-03-27T12:00:00Z" },
          end: { dateTime: "2026-03-27T13:00:00Z" },
          transparency: "transparent",
          attendees: [{ email: "ben@example.com", responseStatus: "accepted" }],
          hangoutLink: "https://meet.google.com/abc-defg-hij",
        });
        const incremental = yield* api.get(
          `${events}?singleEvents=true&syncToken=${full.body.nextSyncToken}`
        );

        expect(incremental.body.items).toEqual([
          {
            kind: "calendar#event",
            id: added.id,
            etag: added.etag,
            status: "confirmed",
            summary: "Lunch with Ben",
            start: { dateTime: "2026-03-27T12:00:00Z" },
            end: { dateTime: "2026-03-27T13:00:00Z" },
            transparency: "transparent",
            eventType: "default",
            attendees: [
              { email: "ben@example.com", responseStatus: "accepted" },
            ],
            organizer: { email: CALENDAR, self: true },
            hangoutLink: "https://meet.google.com/abc-defg-hij",
            iCalUID: `${added.id}@google.com`,
            updated: "1970-01-01T00:00:00.000Z",
          },
        ]);
      })
    ));

  test("a cancelled event comes back with only its id and status", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const api = yield* authorized;
        const event = yield* fake.calendar.addEvent(CALENDAR, standup);
        const full = yield* api.get(`${events}?singleEvents=true`);
        yield* fake.calendar.cancelEvent(CALENDAR, event.id);
        const incremental = yield* api.get(
          `${events}?singleEvents=true&syncToken=${full.body.nextSyncToken}`
        );
        const fresh = yield* api.get(`${events}?singleEvents=true`);

        expect(incremental.body.items).toEqual([
          { id: event.id, status: "cancelled" },
        ]);
        expect(fresh.body.items).toEqual([]);
      })
    ));

  test("a reused token after invalidateTokens returns 410", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const api = yield* authorized;
        const full = yield* api.get(`${events}?singleEvents=true`);
        yield* fake.calendar.invalidateTokens();

        expect(
          yield* api.get(
            `${events}?singleEvents=true&syncToken=${full.body.nextSyncToken}`
          )
        ).toEqual({
          status: 410,
          body: {
            error: {
              code: 410,
              message:
                "Sync token is no longer valid, a full sync is required.",
              errors: [
                {
                  domain: "global",
                  reason: "fullSyncRequired",
                  message:
                    "Sync token is no longer valid, a full sync is required.",
                },
              ],
            },
          },
        });
      })
    ));

  test("singleEvents expands a weekly series into instances with recurringEventId", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const api = yield* authorized;
        const series = yield* fake.calendar.addEvent(CALENDAR, {
          ...standup,
          recurrence: ["RRULE:FREQ=WEEKLY;COUNT=3"],
        });
        const listed = yield* api.get(`${events}?singleEvents=true`);

        expect(
          listed.body.items.map(
            (item: {
              id: string;
              recurringEventId: string;
              start: { dateTime: string };
              originalStartTime: { dateTime: string };
            }) => [
              item.id,
              item.recurringEventId,
              item.start.dateTime,
              item.originalStartTime.dateTime,
            ]
          )
        ).toEqual([
          [
            `${series.id}_20260326T090000Z`,
            series.id,
            "2026-03-26T09:00:00Z",
            "2026-03-26T09:00:00Z",
          ],
          [
            `${series.id}_20260402T090000Z`,
            series.id,
            "2026-04-02T09:00:00Z",
            "2026-04-02T09:00:00Z",
          ],
          [
            `${series.id}_20260409T090000Z`,
            series.id,
            "2026-04-09T09:00:00Z",
            "2026-04-09T09:00:00Z",
          ],
        ]);
      })
    ));

  test("timeMin and timeMax bound a full list", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const api = yield* authorized;
        yield* fake.calendar.addEvent(CALENDAR, standup);
        yield* fake.calendar.addEvent(CALENDAR, {
          summary: "Ben out",
          start: { date: "2026-05-01" },
          end: { date: "2026-05-02" },
        });
        const listed = yield* api.get(
          `${events}?singleEvents=true&timeMin=2026-04-30T00:00:00Z&timeMax=2026-05-03T00:00:00Z`
        );

        expect(
          listed.body.items.map((item: { summary: string; start: unknown }) => [
            item.summary,
            item.start,
          ])
        ).toEqual([["Ben out", { date: "2026-05-01" }]]);
      })
    ));

  test("freeBusy returns busy ranges and notFound for a calendar it cannot see", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const api = yield* authorized;
        yield* fake.calendar.addEvent(CALENDAR, standup);
        yield* fake.calendar.addEvent(CALENDAR, {
          summary: "Focus",
          start: { dateTime: "2026-03-26T11:00:00Z" },
          end: { dateTime: "2026-03-26T12:00:00Z" },
          transparency: "transparent",
        });

        expect(
          yield* api.send("POST", "/freeBusy", {
            timeMin: "2026-03-26T00:00:00Z",
            timeMax: "2026-03-27T00:00:00Z",
            items: [{ id: CALENDAR }, { id: "stranger@example.com" }],
          })
        ).toEqual({
          status: 200,
          body: {
            kind: "calendar#freeBusy",
            timeMin: "2026-03-26T00:00:00.000Z",
            timeMax: "2026-03-27T00:00:00.000Z",
            calendars: {
              [CALENDAR]: {
                busy: [
                  {
                    start: "2026-03-26T09:00:00.000Z",
                    end: "2026-03-26T09:30:00.000Z",
                  },
                ],
              },
              "stranger@example.com": {
                errors: [{ domain: "global", reason: "notFound" }],
                busy: [],
              },
            },
          },
        });
      })
    ));

  test("events.patch with a stale If-Match returns 412 and a fresh one applies", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const api = yield* authorized;
        const event = yield* fake.calendar.addEvent(CALENDAR, standup);
        yield* fake.calendar.moveEvent(CALENDAR, event.id, {
          start: { dateTime: "2026-03-26T10:00:00Z" },
          end: { dateTime: "2026-03-26T10:30:00Z" },
        });
        const stale = yield* api.send(
          "PATCH",
          `${events}/${event.id}`,
          { summary: "Renamed" },
          { "if-match": event.etag }
        );
        const current = yield* api.get(`${events}/${event.id}`);
        const fresh = yield* api.send(
          "PATCH",
          `${events}/${event.id}`,
          { summary: "Renamed" },
          { "if-match": current.body.etag }
        );

        expect(stale).toEqual({
          status: 412,
          body: {
            error: {
              code: 412,
              message: "Precondition Failed",
              errors: [
                {
                  domain: "global",
                  reason: "conditionNotMet",
                  message: "Precondition Failed",
                  locationType: "header",
                  location: "If-Match",
                },
              ],
            },
          },
        });
        expect([fresh.status, fresh.body.summary, fresh.body.start]).toEqual([
          200,
          "Renamed",
          { dateTime: "2026-03-26T10:00:00Z" },
        ]);
      })
    ));

  test("insert keeps private extended properties and delete cancels", () =>
    run(
      Effect.gen(function* () {
        const api = yield* authorized;
        const inserted = yield* api.send("POST", events, {
          ...standup,
          summary: "Hold: Ben",
          transparency: "transparent",
          extendedProperties: { private: { avazalHoldId: "hold_1" } },
        });
        const removed = yield* api.send(
          "DELETE",
          `${events}/${inserted.body.id}`,
          undefined
        );
        const after = yield* api.get(`${events}/${inserted.body.id}`);

        expect([
          inserted.status,
          inserted.body.extendedProperties,
          removed.status,
          after.body.status,
        ]).toEqual([
          200,
          { private: { avazalHoldId: "hold_1" } },
          204,
          "cancelled",
        ]);
      })
    ));

  test("insert honours a client event id and rejects a second insert with it", () =>
    run(
      Effect.gen(function* () {
        const google = yield* authorized;
        const first = yield* google.send("POST", events, {
          ...standup,
          id: "avhold0000000000000000000001",
        });
        expect(first.status).toBe(200);
        expect(first.body.id).toBe("avhold0000000000000000000001");
        const again = yield* google.send("POST", events, {
          ...standup,
          id: "avhold0000000000000000000001",
        });
        expect(again.status).toBe(409);
        const listed = yield* google.get(events);
        expect(
          listed.body.items.filter(
            (item: { id: string }) => item.id === "avhold0000000000000000000001"
          )
        ).toHaveLength(1);
      })
    ));

  test("delete needs a fresh If-Match and an event deletes once", () =>
    run(
      Effect.gen(function* () {
        const google = yield* authorized;
        const created = yield* google.send("POST", events, standup);
        const path = `${events}/${created.body.id}`;
        const stale = yield* google.send("DELETE", path, undefined, {
          "if-match": '"stale"',
        });
        expect(stale.status).toBe(412);
        const fresh = yield* google.send("DELETE", path, undefined, {
          "if-match": created.body.etag,
        });
        expect(fresh.status).toBe(204);
        const again = yield* google.send("DELETE", path, undefined);
        expect(again.status).toBe(410);
      })
    ));

  test("a watched calendar posts the channel token when an event moves", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const api = yield* authorized;
        const hook = yield* webhook;
        const event = yield* fake.calendar.addEvent(CALENDAR, standup);
        const watched = yield* api.send("POST", `${events}/watch`, {
          id: "chan-1",
          type: "web_hook",
          address: hook.address,
          token: "channel-secret",
        });
        yield* fake.calendar.moveEvent(CALENDAR, event.id, {
          start: { dateTime: "2026-03-26T10:00:00Z" },
          end: { dateTime: "2026-03-26T10:30:00Z" },
        });
        yield* fake.calendar.flushNotifications();
        const stopped = yield* api.send("POST", "/channels/stop", {
          id: "chan-1",
          resourceId: watched.body.resourceId,
        });
        yield* fake.calendar.moveEvent(CALENDAR, event.id, standup);
        yield* fake.calendar.flushNotifications();

        expect([watched.status, watched.body.id, stopped.status]).toEqual([
          200,
          "chan-1",
          204,
        ]);
        expect(hook.received).toEqual([
          {
            channel: "chan-1",
            token: "channel-secret",
            state: "sync",
            message: "1",
          },
          {
            channel: "chan-1",
            token: "channel-secret",
            state: "exists",
            message: "2",
          },
        ]);
      }).pipe(Effect.scoped)
    ));
  test("an event added between pages still reaches the next incremental list", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const api = yield* authorized;
        for (const day of ["10", "11", "12"]) {
          yield* fake.calendar.addEvent(CALENDAR, {
            summary: `Day ${day}`,
            start: { dateTime: `2026-04-${day}T09:00:00Z` },
            end: { dateTime: `2026-04-${day}T10:00:00Z` },
          });
        }
        const first = yield* api.get(`${events}?maxResults=2`);
        const early = yield* fake.calendar.addEvent(CALENDAR, {
          summary: "Early",
          start: { dateTime: "2026-04-01T09:00:00Z" },
          end: { dateTime: "2026-04-01T10:00:00Z" },
        });
        const second = yield* api.get(
          `${events}?maxResults=2&pageToken=${first.body.nextPageToken}`
        );
        const next = yield* api.get(
          `${events}?syncToken=${second.body.nextSyncToken}`
        );

        expect(
          [...first.body.items, ...second.body.items].map(
            (item: { summary: string }) => item.summary
          )
        ).toEqual(["Day 10", "Day 11", "Day 12"]);
        expect(next.body.items.map((item: { id: string }) => item.id)).toEqual([
          early.id,
        ]);
      })
    ));

  test("an event moved between pages neither hides another nor goes missing", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const api = yield* authorized;
        const added: string[] = [];
        for (const day of ["10", "11", "12", "13"]) {
          const event = yield* fake.calendar.addEvent(CALENDAR, {
            summary: `Day ${day}`,
            start: { dateTime: `2026-04-${day}T09:00:00Z` },
            end: { dateTime: `2026-04-${day}T10:00:00Z` },
          });
          added.push(event.id);
        }
        const first = yield* api.get(`${events}?maxResults=2`);
        yield* fake.calendar.moveEvent(CALENDAR, added[0] ?? "", {
          start: { dateTime: "2026-04-20T09:00:00Z" },
          end: { dateTime: "2026-04-20T10:00:00Z" },
        });
        const second = yield* api.get(
          `${events}?maxResults=2&pageToken=${first.body.nextPageToken}`
        );
        const next = yield* api.get(
          `${events}?syncToken=${second.body.nextSyncToken}`
        );

        expect(
          [...first.body.items, ...second.body.items].map(
            (item: { summary: string }) => item.summary
          )
        ).toEqual(["Day 10", "Day 11", "Day 12", "Day 13"]);
        expect(next.body.items.map((item: { id: string }) => item.id)).toEqual([
          added[0],
        ]);
      })
    ));

  test("a zero INTERVAL is read as 1 instead of hanging", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const api = yield* authorized;
        yield* fake.calendar.addEvent(CALENDAR, {
          summary: "Broken",
          start: { dateTime: "2026-03-01T09:00:00Z" },
          end: { dateTime: "2026-03-01T09:15:00Z" },
          recurrence: ["RRULE:FREQ=DAILY;INTERVAL=0"],
        });
        const { body } = yield* api.get(
          `${events}?singleEvents=true&timeMin=2026-03-01T00:00:00Z&timeMax=2026-03-03T00:00:00Z`
        );

        expect(body.items.length).toBe(2);
      })
    ));

  test("a page token only continues the listing it came from", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const api = yield* authorized;
        yield* fake.calendar.addCalendar({
          id: "team@example.com",
          summary: "Team",
          timeZone: "UTC",
        });
        for (const day of ["10", "11", "12"]) {
          yield* fake.calendar.addEvent(CALENDAR, {
            summary: `Day ${day}`,
            start: { dateTime: `2026-04-${day}T09:00:00Z` },
            end: { dateTime: `2026-04-${day}T10:00:00Z` },
          });
        }
        const first = yield* api.get(`${events}?maxResults=2`);
        const team = `/calendars/${encodeURIComponent("team@example.com")}/events`;
        const crossed = yield* api.get(
          `${team}?maxResults=2&pageToken=${first.body.nextPageToken}`
        );
        const last = yield* api.get(
          `${events}?maxResults=2&pageToken=${first.body.nextPageToken}`
        );
        const replayed = yield* api.get(
          `${events}?maxResults=2&pageToken=${first.body.nextPageToken}`
        );

        expect([crossed.status, last.status, replayed.status]).toEqual([
          400, 200, 400,
        ]);
      })
    ));

  test("singleEvents keeps today's instances of a daily series started years ago", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const api = yield* authorized;
        yield* fake.calendar.addEvent(CALENDAR, {
          summary: "Daily",
          start: { dateTime: "2024-01-01T09:00:00Z" },
          end: { dateTime: "2024-01-01T09:15:00Z" },
          recurrence: ["RRULE:FREQ=DAILY"],
        });
        const { body } = yield* api.get(
          `${events}?singleEvents=true&timeMin=2026-03-01T00:00:00Z&timeMax=2026-03-03T00:00:00Z`
        );

        expect(
          body.items.map(
            (item: { start: { dateTime: string } }) => item.start.dateTime
          )
        ).toEqual(["2026-03-01T09:00:00Z", "2026-03-02T09:00:00Z"]);
      })
    ));

  test("queued notifications carry increasing message numbers and stop at expiration", () =>
    run(
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const api = yield* authorized;
        const hook = yield* webhook;
        const event = yield* fake.calendar.addEvent(CALENDAR, standup);
        yield* api.send("POST", `${events}/watch`, {
          id: "chan-2",
          type: "web_hook",
          address: hook.address,
          expiration: "60000",
        });
        yield* fake.calendar.notify(CALENDAR);
        yield* fake.calendar.notify(CALENDAR);
        yield* fake.calendar.flushNotifications();
        yield* TestClock.adjust("2 minutes");
        yield* fake.calendar.moveEvent(CALENDAR, event.id, {
          start: { dateTime: "2026-03-26T11:00:00Z" },
          end: { dateTime: "2026-03-26T11:30:00Z" },
        });
        yield* fake.calendar.flushNotifications();

        expect(hook.received.map(({ message }) => message)).toEqual([
          "1",
          "2",
          "3",
        ]);
      }).pipe(Effect.scoped)
    ));
});
