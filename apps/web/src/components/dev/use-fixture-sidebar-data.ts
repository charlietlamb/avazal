import type {
  CalendarEventView,
  CalendarView,
} from "@avazal/schema/calendar-api";
import { addDays } from "@avazal/schema/zoned-time";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { localToday } from "@/calendar/calendar-layout";
import {
  calendarEventsQuery,
  calendarsQuery,
} from "@/calendar/calendar-queries";
import {
  CALENDAR_VIEWS,
  daysWindow,
  rangeDays,
} from "@/calendar/calendar-range";
import { at, FIXTURE_NOW } from "@/components/dev/mail-fixture-builders";
import { NO_EDITS } from "@/components/dev/mail-fixture-edits";
import { fixtureInbox } from "@/components/dev/mail-fixtures";
import { browserTimeZone } from "@/lib/browser-time-zone";
import { inboxQuery, labelsQuery, scheduledQuery } from "@/mail/mail-queries";
import { schedulingPreferencesQuery } from "@/settings/settings-queries";

const NEEDS_REPLY = { tab: "needs_reply" } as const;
const CALENDAR_KEY = ["calendar"];
const SEEDED_DAYS = 21;
const FIRST_SEEDED_OFFSET = -7;

const FIXTURE_CALENDARS: readonly CalendarView[] = [
  {
    id: "cal_work",
    accountId: "macc_charlie",
    googleId: "charlie@avazal.com",
    summary: "Charlie Lamb",
    color: null,
    primary: true,
    selected: true,
    timeZone: browserTimeZone(),
  },
];

const meeting = (
  id: string,
  title: string,
  start: Date,
  end: Date
): CalendarEventView => ({
  id,
  calendarId: "cal_work",
  title,
  time: { _tag: "Timed", start, end, timeZone: browserTimeZone() },
  kind: "default",
  availability: "busy",
  status: "confirmed",
  meetingLink: null,
});

export const FIXTURE_EVENTS: readonly CalendarEventView[] = [
  meeting("evt_standup", "Team standup", at(19, 9, 30), at(19, 10)),
  meeting("cevt_harbor", "Harbor pilot review", at(19, 14), at(19, 15)),
  meeting("evt_board", "Board prep", at(20, 11), at(20, 12, 30)),
  meeting("evt_lumen", "Lumen Health intro", at(21, 10), at(21, 10, 45)),
  meeting("evt_maya", "Maya / partners", at(21, 15), at(21, 16)),
  meeting("evt_hiring", "Hiring sync", at(22, 9), at(22, 9, 30)),
  meeting("evt_demo", "Customer demo", at(23, 13), at(23, 14)),
];

const overlapping = (from: Date, to: Date) =>
  FIXTURE_EVENTS.filter(
    (event) =>
      event.time._tag === "Timed" &&
      event.time.start < to &&
      event.time.end > from
  );

export function useFixtureSidebarData() {
  const queryClient = useQueryClient();
  useState(() => {
    const inboxKey = inboxQuery(NEEDS_REPLY).queryKey;
    const inbox = fixtureInbox("default", NEEDS_REPLY, NO_EDITS);
    for (const key of [
      inboxKey,
      CALENDAR_KEY,
      labelsQuery().queryKey,
      scheduledQuery().queryKey,
      schedulingPreferencesQuery.queryKey,
    ]) {
      queryClient.setQueryDefaults(key, { enabled: false });
    }
    if (inbox.status === "ready") {
      queryClient.setQueryData(inboxKey, inbox.page);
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
  });
}
