import {
  Calendars,
  CalendarsLive,
} from "@avazal/calendar/repositories/calendars";
import {
  CalendarEvents,
  CalendarEventsLive,
} from "@avazal/calendar/repositories/events";
import { Database } from "@avazal/db/client";
import {
  calendarCalendar,
  mailAccount,
  schedulingPreferences,
} from "@avazal/db/schema";
import { COMPANY, charlie } from "@avazal/fixtures/story";
import {
  MailAccounts,
  MailAccountsLive,
} from "@avazal/mail/repositories/accounts/mail-accounts";
import {
  SchedulingPreferences,
  type Weekday,
} from "@avazal/schema/calendar/scheduling";
import { scopesFor } from "@avazal/schema/providers/capability";
import { scopeList } from "@avazal/schema/providers/oauth-scope";
import { eq } from "drizzle-orm";
import { Effect, Layer, Option, Schema } from "effect";
import {
  demoSlots,
  PRIMARY_CALENDAR,
  TEAM_CALENDAR,
  TIME_ZONE,
} from "./calendar-events";
import type { DemoContext } from "./context";

const CALENDAR_ENTRIES = [
  {
    googleId: PRIMARY_CALENDAR,
    summary: charlie.name,
    primary: true,
    selected: true,
    color: "#4f7cff",
    timeZone: TIME_ZONE,
  },
  {
    googleId: TEAM_CALENDAR,
    summary: `${COMPANY.name} team`,
    primary: false,
    selected: true,
    color: "#e0a030",
    timeZone: TIME_ZONE,
  },
] as const;

const WEEKDAYS: readonly Weekday[] = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
];

const PREFERENCES = Schema.decodeUnknownSync(SchedulingPreferences)({
  timeZone: TIME_ZONE,
  workingHours: WEEKDAYS.map((day) => ({ day, start: 540, end: 1080 })),
  focusBlocks: WEEKDAYS.map((day) => ({ day, start: 600, end: 720 })),
  meetingMinutes: 30,
  bufferMinutes: 10,
  minimumNoticeMinutes: 240,
});

const FAR_FUTURE_YEARS = 5;

const grantCalendar = (context: DemoContext) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const accounts = yield* MailAccounts;
    const [row] = yield* Effect.promise(() =>
      db
        .select({ scope: mailAccount.scope })
        .from(mailAccount)
        .where(eq(mailAccount.id, context.mailAccountId))
    );
    const scope = new Set([
      ...scopeList(row?.scope),
      ...scopesFor(["calendar"]),
    ]);
    yield* accounts.recordGrant(context.mailAccountId, [...scope].join(" "));
  });

export const seedCalendar = (context: DemoContext) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const calendars = yield* Calendars;
    const events = yield* CalendarEvents;
    yield* grantCalendar(context);
    const account = yield* calendars.account(context.mailAccountId);
    if (account === undefined) {
      return yield* Effect.dieMessage("demo calendar needs the demo mailbox");
    }
    const stored = yield* calendars.replaceList(
      account,
      CALENDAR_ENTRIES,
      context.now
    );
    const slots = demoSlots(context.now);
    yield* Effect.forEach(stored, (calendar) =>
      events.apply(calendar, {
        changes: slots
          .filter((slot) => slot.calendar === calendar.googleId)
          .map((slot) => ({ _tag: "Upsert", event: slot.event }) as const),
        cursor: Option.none(),
        reset: true,
      })
    );
    const farFuture = new Date(context.now);
    farFuture.setUTCFullYear(farFuture.getUTCFullYear() + FAR_FUTURE_YEARS);
    yield* Effect.promise(() =>
      db
        .update(calendarCalendar)
        .set({ updatedAt: farFuture })
        .where(eq(calendarCalendar.accountId, context.mailAccountId))
    );
    yield* Effect.promise(() =>
      db
        .insert(schedulingPreferences)
        .values({
          userId: context.owner.userId,
          ...PREFERENCES,
          createdAt: context.now,
          updatedAt: context.now,
        })
        .onConflictDoUpdate({
          target: schedulingPreferences.userId,
          set: { ...PREFERENCES, updatedAt: context.now },
        })
    );
  }).pipe(Effect.withSpan("DemoSeed.calendar"));

export const CalendarSeedLive = Layer.mergeAll(
  CalendarsLive,
  CalendarEventsLive,
  MailAccountsLive
);
