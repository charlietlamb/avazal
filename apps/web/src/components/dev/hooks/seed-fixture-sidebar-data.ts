import {
  type CalendarEventView,
  CalendarEventWireId,
  CalendarId,
  CalendarView,
} from "@avazal/schema/calendar/api";
import { addDays } from "@avazal/schema/time/zoned-time";
import type { QueryClient } from "@tanstack/react-query";
import {
  calendarEventsQuery,
  calendarsQuery,
} from "@/calendar/calendar-queries";
import {
  CALENDAR_VIEWS,
  daysWindow,
  rangeDays,
} from "@/calendar/calendar-range";
import { localToday } from "@/calendar/layout/calendar-layout";
import {
  at,
  FIXTURE_NOW,
} from "@/components/dev/mail/fixtures/mail-fixture-builders";
import { NO_EDITS } from "@/components/dev/mail/fixtures/mail-fixture-edits";
import { fixtureInbox } from "@/components/dev/mail/fixtures/mail-fixtures";
import { seedQuery } from "@/components/dev/mail/seed-query";
import { browserTimeZone } from "@/lib/browser-time-zone";
import { inboxQuery, scheduledQuery } from "@/mail/data/mail-queries";
import { schedulingPreferencesQuery } from "@/settings/api/settings-queries";

const NEEDS_REPLY = { tab: "needs_reply" } as const;
const CALENDAR_KEY = ["calendar"];
const SEEDED_DAYS = 21;
const FIRST_SEEDED_OFFSET = -7;

const FIXTURE_MAILBOX = CalendarView.fields.accountId.make("macc_charlie");

const FIXTURE_CALENDARS: readonly CalendarView[] = [
  {
    id: CalendarId.make("cal_work"),
    accountId: FIXTURE_MAILBOX,
    googleId: "charlie@avazal.com",
    summary: "Charlie Lamb",
    color: "#3E8E7E",
    primary: true,
    selected: true,
    timeZone: browserTimeZone(),
  },
  ...[
    { id: "cal_product", summary: "Product", color: "#4471D0" },
    { id: "cal_hiring", summary: "Hiring", color: "#E0A033" },
    { id: "cal_personal", summary: "Personal", color: "#CE7492" },
    { id: "cal_plain", summary: "No colour", color: null },
  ].map((calendar) => ({
    ...calendar,
    id: CalendarId.make(calendar.id),
    accountId: FIXTURE_MAILBOX,
    googleId: `${calendar.id}@avazal.com`,
    primary: false,
    selected: true,
    timeZone: browserTimeZone(),
  })),
];

const PRODUCT = { calendarId: CalendarId.make("cal_product") };
const HIRING = { calendarId: CalendarId.make("cal_hiring") };

const meeting = (
  id: string,
  title: string,
  start: Date,
  end: Date,
  look: Partial<CalendarEventView> = {}
): CalendarEventView => ({
  id: CalendarEventWireId.make(id),
  calendarId: CalendarId.make("cal_work"),
  title,
  time: { _tag: "Timed", start, end, timeZone: browserTimeZone() },
  kind: "default",
  availability: "busy",
  status: "confirmed",
  meetingLink: null,
  ...look,
});

export const FIXTURE_EVENTS: readonly CalendarEventView[] = [
  meeting("evt_standup", "Team standup", at(19, 9, 30), at(19, 10)),
  meeting("cevt_harbor", "Harbor pilot review", at(19, 14), at(19, 15)),
  meeting("evt_board", "Board prep", at(20, 11), at(20, 12, 30)),
  meeting("evt_lumen", "Lumen Health intro", at(21, 10), at(21, 10, 45)),
  meeting("evt_maya", "Maya / partners", at(21, 15), at(21, 16)),
  meeting("evt_hiring", "Hiring sync", at(22, 9), at(22, 9, 30)),
  meeting("evt_demo", "Customer demo", at(23, 13), at(23, 14)),
  meeting("evt_deploy", "Deploy check", at(19, 8, 30), at(19, 8, 35)),
  meeting("evt_design", "Design review", at(19, 9), at(19, 9, 30), PRODUCT),
  meeting(
    "evt_investor",
    "Investor update",
    at(19, 10),
    at(19, 10, 45),
    PRODUCT
  ),
  meeting("evt_hire", "Hiring panel", at(19, 11), at(19, 11, 30), HIRING),
  meeting("evt_call", "Customer call", at(19, 11, 15), at(19, 12)),
  meeting("evt_lunch", "Lunch", at(19, 13), at(19, 14), {
    calendarId: CalendarId.make("cal_personal"),
    availability: "free",
  }),
  meeting("evt_hold", "Hold for Owen", at(19, 14, 30), at(19, 14, 45), {
    status: "tentative",
  }),
  meeting(
    "evt_tegus",
    "Tegus Consulting - Intro Call!",
    at(20, 14),
    at(20, 14, 15)
  ),
  meeting("evt_base", "Base consulting call", at(20, 14, 15), at(20, 14, 30)),
  meeting("evt_owen", "Sync with Owen", at(23, 10, 30), at(23, 10, 45)),
  meeting("evt_ayush", "Sync with Ayush", at(23, 10, 45), at(23, 11)),
  meeting("evt_john", "Sync with John", at(23, 11), at(23, 11, 15)),
  meeting("evt_plain", "No calendar colour", at(22, 11), at(22, 12), {
    calendarId: CalendarId.make("cal_plain"),
  }),
];

const overlapping = (from: Date, to: Date) =>
  FIXTURE_EVENTS.filter(
    (event) =>
      event.time._tag === "Timed" &&
      event.time.start < to &&
      event.time.end > from
  );

export function seedFixtureSidebarData(queryClient: QueryClient) {
  const inbox = fixtureInbox("default", NEEDS_REPLY, NO_EDITS);
  seedQuery(
    queryClient,
    inboxQuery(NEEDS_REPLY).queryKey,
    inbox.status === "ready" ? inbox.page : undefined
  );
  for (const key of [
    CALENDAR_KEY,
    scheduledQuery().queryKey,
    schedulingPreferencesQuery.queryKey,
  ]) {
    seedQuery(queryClient, key, undefined);
  }
  queryClient.setQueryData(calendarsQuery().queryKey, FIXTURE_CALENDARS);
  const timeZone = browserTimeZone();
  const today = localToday(FIXTURE_NOW, timeZone);
  for (let offset = 0; offset < SEEDED_DAYS; offset++) {
    const day = addDays(today, FIRST_SEEDED_OFFSET + offset);
    for (const view of CALENDAR_VIEWS) {
      const window = daysWindow(rangeDays(view, day), timeZone);
      queryClient.setQueryData(
        calendarEventsQuery(window).queryKey,
        overlapping(window.from, window.to)
      );
    }
  }
}
