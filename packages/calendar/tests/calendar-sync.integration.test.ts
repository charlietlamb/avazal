import { describe, expect } from "bun:test";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { calendarEvent } from "@avazal/db/schema";
import { GmailFake } from "@avazal/fakes/gmail/gmail-fake";
import { MailAccounts } from "@avazal/mail/repositories/accounts/mail-accounts";
import { MailAccountId } from "@avazal/schema/mail/events";
import { scopesFor } from "@avazal/schema/providers/capability";
import { it } from "@avazal/testing/effect-test";
import { eq, sql } from "drizzle-orm";
import { Effect, type Layer, TestClock } from "effect";
import { Calendars } from "../src/repositories/calendars";
import { CalendarEvents } from "../src/repositories/events";
import { CalendarEventsTable } from "../src/repositories/sealed-calendar";
import { CalendarSync } from "../src/services/calendar-sync";
import { GoogleCalendarLive } from "../src/services/google-calendar";
import {
  CalendarHarness,
  calendarHarness,
  connectAccount,
  enqueued,
  meetingProjections,
} from "./calendar-harness";

const NOW = Date.parse("2026-04-15T12:00:00Z");
const STANDUP_LINK = "https://meet.google.com/abc-defg-hij";

const rows = (accountId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select()
        .from(calendarEvent)
        .where(eq(calendarEvent.accountId, accountId))
    )
  ).pipe(
    Effect.flatMap((stored) =>
      Effect.flatMap(SealedTables, (sealed) =>
        sealed.open(CalendarEventsTable, stored)
      )
    ),
    Effect.map((opened) =>
      opened.toSorted((a, b) => (a.title < b.title ? -1 : 1))
    )
  );

const rowVersions = (accountId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.execute<{ version: string }>(
        sql`select xmin::text as version from calendar_calendars where account_id = ${accountId}
            union all select xmin::text from calendar_events where account_id = ${accountId}`
      )
    )
  ).pipe(Effect.map(({ rows }) => rows.map((row) => row.version).sort()));

const APRIL = {
  firstDate: "2026-03-01",
  endDate: "2026-05-01",
  from: new Date("2026-03-01T00:00:00Z"),
  to: new Date("2026-05-01T00:00:00Z"),
};

const seed = Effect.gen(function* () {
  yield* TestClock.setTime(NOW);
  const fake = yield* GmailFake;
  const calendarId = fake.emailAddress;
  const standup = yield* fake.calendar.addEvent(calendarId, {
    summary: "Standup",
    hangoutLink: STANDUP_LINK,
    start: { dateTime: "2026-04-16T09:00:00Z", timeZone: "Europe/London" },
    end: { dateTime: "2026-04-16T09:30:00Z", timeZone: "Europe/London" },
  });
  yield* fake.calendar.addEvent(calendarId, {
    summary: "Clocks change",
    start: { date: "2026-03-29" },
    end: { date: "2026-03-30" },
  });
  yield* fake.calendar.addEvent(calendarId, {
    summary: "Holiday",
    eventType: "outOfOffice",
    transparency: "transparent",
    start: { dateTime: "2026-04-20T00:00:00Z" },
    end: { dateTime: "2026-04-21T00:00:00Z" },
  });
  return { calendarId, standup };
});

const test = (
  name: string,
  body: Effect.Effect<
    void,
    unknown,
    Layer.Layer.Success<typeof CalendarHarness>
  >,
  harness = CalendarHarness
) => it.effect(name, () => body.pipe(Effect.provide(harness)));

describe("CalendarSync over the Google fake", () => {
  test(
    "backfill lists calendars and stores their events",
    Effect.gen(function* () {
      const { accountId } = yield* connectAccount("cal-first");
      yield* seed;
      yield* (yield* CalendarSync).backfill(accountId);
      const stored = yield* rows(accountId);
      const [calendar] = yield* (yield* Calendars).list(accountId);

      expect(calendar?.cursor?.syncToken).toBeString();
      expect(calendar?.channelId).toBeString();
      expect(
        stored.map(({ title, kind, availability, timeKind }) => ({
          title,
          kind,
          availability,
          timeKind,
        }))
      ).toEqual([
        {
          title: "Clocks change",
          kind: "default",
          availability: "busy",
          timeKind: "AllDay",
        },
        {
          title: "Holiday",
          kind: "outOfOffice",
          availability: "free",
          timeKind: "Timed",
        },
        {
          title: "Standup",
          kind: "default",
          availability: "busy",
          timeKind: "Timed",
        },
      ]);
      expect(stored[0]).toMatchObject({
        startDate: "2026-03-29",
        endDate: "2026-03-30",
        startsAt: null,
      });
    })
  );

  test(
    "a sync that stores events queues the meeting projection",
    Effect.gen(function* () {
      const { accountId } = yield* connectAccount("cal-meetings");
      yield* seed;
      meetingProjections.length = 0;
      yield* (yield* CalendarSync).backfill(accountId);

      expect(meetingProjections.map((request) => request.accountId)).toContain(
        accountId
      );
    })
  );

  test(
    "incremental sync applies moves and cancellations",
    Effect.gen(function* () {
      const { accountId } = yield* connectAccount("cal-incremental");
      const { calendarId, standup } = yield* seed;
      const sync = yield* CalendarSync;
      const fake = yield* GmailFake;
      yield* sync.backfill(accountId);

      yield* fake.calendar.moveEvent(calendarId, standup.id, {
        start: { dateTime: "2026-04-16T10:00:00Z" },
        end: { dateTime: "2026-04-16T10:30:00Z" },
      });
      yield* sync.sync(accountId, calendarId, "push");
      const moved = (yield* rows(accountId)).find(
        (row) => row.title === "Standup"
      );
      expect(moved?.startsAt).toEqual(new Date("2026-04-16T10:00:00Z"));

      yield* fake.calendar.cancelEvent(calendarId, standup.id);
      yield* sync.sync(accountId, calendarId, "push");
      expect((yield* rows(accountId)).map((row) => row.title)).toEqual([
        "Clocks change",
        "Holiday",
      ]);
    })
  );

  test(
    "an unchanged sweep writes nothing and queues no meeting projection",
    Effect.gen(function* () {
      const { accountId } = yield* connectAccount("cal-unchanged");
      const { calendarId } = yield* seed;
      const sync = yield* CalendarSync;
      const calendars = yield* Calendars;
      const fake = yield* GmailFake;
      yield* sync.backfill(accountId);
      const versions = yield* rowVersions(accountId);
      const [synced] = yield* calendars.list(accountId);
      meetingProjections.length = 0;

      yield* sync.sync(accountId, calendarId, "sweep");
      expect(yield* rowVersions(accountId)).toEqual(versions);
      expect(meetingProjections).toEqual([]);

      yield* fake.calendar.addEvent(calendarId, {
        summary: "Added later",
        start: { dateTime: "2026-04-17T09:00:00Z" },
        end: { dateTime: "2026-04-17T10:00:00Z" },
      });
      yield* sync.sync(accountId, calendarId, "sweep");
      const [advanced] = yield* calendars.list(accountId);

      expect((yield* rows(accountId)).map((row) => row.title)).toContain(
        "Added later"
      );
      expect(advanced?.cursor?.syncToken).not.toEqual(
        synced?.cursor?.syncToken
      );
      expect(meetingProjections.map((request) => request.accountId)).toEqual([
        accountId,
      ]);
    })
  );

  test(
    "an expired sync token reconciles events without replacing retained IDs",
    Effect.gen(function* () {
      const { accountId, organizationId, userId } =
        yield* connectAccount("cal-expired");
      const { calendarId } = yield* seed;
      const sync = yield* CalendarSync;
      const fake = yield* GmailFake;
      yield* sync.backfill(accountId);
      const before = yield* (yield* Calendars).list(accountId);
      const original = yield* rows(accountId);
      const standupRow = original.find(({ title }) => title === "Standup");
      const holiday = original.find(({ title }) => title === "Holiday");
      if (!(standupRow && holiday)) {
        return yield* Effect.dieMessage("expected seeded events");
      }

      yield* fake.calendar.moveEvent(calendarId, standupRow.googleId, {
        start: { dateTime: "2026-04-16T10:00:00Z" },
        end: { dateTime: "2026-04-16T10:30:00Z" },
      });
      yield* fake.calendar.cancelEvent(calendarId, holiday.googleId);
      yield* fake.calendar.invalidateTokens();
      yield* fake.calendar.addEvent(calendarId, {
        summary: "Added after reset",
        start: { dateTime: "2026-04-17T09:00:00Z" },
        end: { dateTime: "2026-04-17T10:00:00Z" },
      });
      yield* sync.sync(accountId, calendarId, "push");
      const after = yield* (yield* Calendars).list(accountId);

      const reconciled = yield* rows(accountId);
      expect(reconciled.map((row) => row.title)).toEqual([
        "Added after reset",
        "Clocks change",
        "Standup",
      ]);
      expect(reconciled.find(({ title }) => title === "Standup")).toMatchObject(
        {
          id: standupRow.id,
          startsAt: new Date("2026-04-16T10:00:00Z"),
        }
      );
      const events = yield* CalendarEvents;
      const viewer = { organizationId, userId };
      const listed = (yield* events.between(viewer, APRIL)).find(
        ({ id }) => id === standupRow.id
      );
      expect(listed).toMatchObject({
        title: "Standup",
        meetingLink: STANDUP_LINK,
        time: { _tag: "Timed", start: new Date("2026-04-16T10:00:00Z") },
      });
      expect((yield* events.detail(viewer, standupRow.id))?.view).toEqual(
        listed
      );
      expect(after[0]?.cursor?.syncToken).not.toEqual(
        before[0]?.cursor?.syncToken
      );
    })
  );

  test(
    "the fleet sweeps live calendars and renews channels near expiry",
    Effect.gen(function* () {
      const { accountId } = yield* connectAccount("cal-fleet");
      const { calendarId } = yield* seed;
      const sync = yield* CalendarSync;
      yield* sync.backfill(accountId);
      enqueued.length = 0;

      expect(yield* sync.renewWatches()).toBe(0);
      expect(yield* sync.sweepStale()).toBe(1);
      yield* TestClock.adjust("167 hours");
      expect(yield* sync.renewWatches()).toBe(1);
      expect(enqueued).toEqual([
        { _tag: "CalendarSync", accountId, calendarId },
        { _tag: "RenewCalendarWatch", accountId, calendarId },
      ]);
    })
  );

  test(
    "the fleet restores a missing watch without changing the sync cursor",
    Effect.gen(function* () {
      const { accountId } = yield* connectAccount("cal-missing-watch");
      const { calendarId } = yield* seed;
      const sync = yield* CalendarSync;
      const calendars = yield* Calendars;
      yield* sync.backfill(accountId);
      const before = yield* calendars
        .find(accountId, calendarId)
        .pipe(Effect.flatMap(Effect.fromNullable));
      expect(before.cursor?.syncToken).toBeString();
      expect(before.channelId).toBeString();
      yield* calendars.setChannel(before, null, new Date(NOW));
      enqueued.length = 0;

      expect(yield* sync.renewWatches()).toBe(1);
      expect(enqueued).toEqual([
        { _tag: "RenewCalendarWatch", accountId, calendarId },
      ]);

      yield* sync.renewWatch(accountId, calendarId);
      const after = yield* calendars
        .find(accountId, calendarId)
        .pipe(Effect.flatMap(Effect.fromNullable));
      expect(after.channelId).toBeString();
      expect(after.channelId).not.toBe(before.channelId);
      expect(after.cursor).toEqual(before.cursor);
      expect(yield* sync.renewWatches()).toBe(0);

      yield* calendars.setChannel(after, null, new Date(NOW));
      yield* calendars.clearCursor(after);
      enqueued.length = 0;
      expect(yield* sync.renewWatches()).toBe(0);
      expect(enqueued).toEqual([]);
    })
  );

  test(
    "the fleet does not schedule watches when the webhook is disabled",
    Effect.gen(function* () {
      const { accountId } = yield* connectAccount("cal-no-webhook");
      const { calendarId } = yield* seed;
      const sync = yield* CalendarSync;
      const calendars = yield* Calendars;
      yield* sync.backfill(accountId);
      const calendar = yield* calendars.find(accountId, calendarId);
      expect(calendar?.cursor?.syncToken).toBeString();
      expect(calendar?.channelId).toBeNull();
      enqueued.length = 0;

      expect(yield* sync.renewWatches()).toBe(0);
      expect(enqueued).toEqual([]);
    }),
    calendarHarness(GoogleCalendarLive, false)
  );

  test(
    "renewing a watch replaces the channel and queues a catch-up sync",
    Effect.gen(function* () {
      const { accountId } = yield* connectAccount("cal-handover");
      const { calendarId } = yield* seed;
      const sync = yield* CalendarSync;
      const calendars = yield* Calendars;
      yield* sync.backfill(accountId);
      const [before] = yield* calendars.list(accountId);
      enqueued.length = 0;

      yield* sync.renewWatch(accountId, calendarId);
      const [after] = yield* calendars.list(accountId);

      expect(after?.channelId).toStartWith(`${accountId}-`);
      expect(after?.channelId).not.toBe(before?.channelId);
      expect(after?.channelResourceId).not.toBe(before?.channelResourceId);
      expect(enqueued).toEqual([
        { _tag: "CalendarSync", accountId, calendarId },
      ]);
    })
  );

  test(
    "the sweep backfills an account once it grants calendar",
    Effect.gen(function* () {
      const { accountId } = yield* connectAccount("cal-grant");
      const sync = yield* CalendarSync;
      enqueued.length = 0;

      expect(yield* sync.sweepStale()).toBe(0);
      yield* (yield* MailAccounts).recordGrant(
        accountId,
        scopesFor(["mail", "calendar"]).join(" ")
      );
      expect(yield* sync.sweepStale()).toBe(1);
      expect(enqueued).toEqual([{ _tag: "CalendarBackfill", accountId }]);
    })
  );

  test(
    "a reconnected mailbox shows each calendar and event once",
    Effect.gen(function* () {
      const { accountId, organizationId, userId } =
        yield* connectAccount("cal-reconnect");
      yield* seed;
      const sync = yield* CalendarSync;
      const calendars = yield* Calendars;
      const events = yield* CalendarEvents;
      const mailboxes = yield* MailAccounts;
      const viewer = { organizationId, userId };
      yield* sync.backfill(accountId);
      expect(yield* calendars.forViewer(viewer)).toHaveLength(1);
      expect(yield* events.between(viewer, APRIL)).toHaveLength(3);

      yield* mailboxes.applySignal(
        accountId,
        { _tag: "Disconnect" },
        new Date(NOW)
      );
      yield* mailboxes.remove(accountId, new Date(NOW));
      expect(yield* calendars.forViewer(viewer)).toEqual([]);
      expect(yield* events.between(viewer, APRIL)).toEqual([]);

      const reconnected = yield* mailboxes
        .create({
          id: MailAccountId.make("macc_cal-reconnect-2"),
          organizationId,
          userId,
          authAccountId: "acct_cal-reconnect",
          provider: "gmail",
          email: "owner@example.com",
          now: new Date(NOW),
        })
        .pipe(Effect.flatMap(Effect.fromNullable));
      yield* mailboxes.applySignal(
        reconnected,
        { _tag: "BackfillStarted" },
        new Date(NOW)
      );
      yield* sync.backfill(reconnected);

      expect(yield* calendars.forViewer(viewer)).toHaveLength(1);
      expect(yield* events.between(viewer, APRIL)).toHaveLength(3);
    })
  );

  test(
    "the sweep deletes a disconnected account's calendars and events",
    Effect.gen(function* () {
      const { accountId } = yield* connectAccount("cal-purge");
      const { accountId: keptId } = yield* connectAccount("cal-purge-kept");
      yield* seed;
      const sync = yield* CalendarSync;
      const calendars = yield* Calendars;
      yield* sync.backfill(accountId);
      yield* sync.backfill(keptId);
      yield* (yield* MailAccounts).applySignal(
        accountId,
        { _tag: "Disconnect" },
        new Date(NOW)
      );
      meetingProjections.length = 0;

      yield* sync.sweepStale();

      expect(yield* calendars.list(accountId)).toEqual([]);
      expect(yield* rows(accountId)).toEqual([]);
      expect(yield* calendars.list(keptId)).toHaveLength(1);
      expect(yield* rows(keptId)).toHaveLength(3);
      expect(meetingProjections).toEqual([
        { accountId, syncedAt: new Date(NOW) },
      ]);
    })
  );

  test(
    "the daily window extension rediscovers calendars added later",
    Effect.gen(function* () {
      const fake = yield* GmailFake;
      const { accountId } = yield* connectAccount("cal-new");
      yield* (yield* MailAccounts).recordGrant(
        accountId,
        scopesFor(["mail", "calendar"]).join(" ")
      );
      const sync = yield* CalendarSync;
      yield* sync.backfill(accountId);
      yield* fake.calendar.addCalendar({
        id: "team@acme.test",
        summary: "Team",
      });
      enqueued.length = 0;

      yield* sync.extendWindows();
      expect(enqueued).toContainEqual({ _tag: "CalendarBackfill", accountId });
      yield* sync.backfill(accountId);
      const stored = yield* (yield* Calendars).list(accountId);
      expect(stored.map(({ googleId }) => googleId).sort()).toEqual(
        [fake.emailAddress, "team@acme.test"].sort()
      );
    })
  );
});
