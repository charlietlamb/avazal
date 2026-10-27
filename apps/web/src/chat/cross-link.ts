import type { CalendarEventView } from "@avazal/schema/calendar-api";
import type { LocalDate } from "@avazal/schema/zoned-time";
import { formatLocalDay } from "@avazal/ui/lib/format-date";
import { plural } from "@avazal/ui/lib/plural";
import { weekdayClock } from "@avazal/ui/lib/time-label";
import { localDateFromKey } from "@/calendar/calendar-layout";
import {
  eventSearch,
  validateCalendarSearch,
} from "@/calendar/calendar-search";
import { searchThread } from "@/mail/mail-search";

export type CrossLink =
  | { readonly kind: "mail-thread"; readonly threadId: string }
  | {
      readonly kind: "calendar-event";
      readonly date: LocalDate;
      readonly eventId: string;
    };

const APP_HOSTS: ReadonlySet<string> = new Set([
  "avazal.com",
  "www.avazal.com",
  "app.avazal.com",
]);

const APP_ORIGIN = "https://www.avazal.com";

const MAIL_PATHS: ReadonlySet<string> = new Set(["/", "/inbox"]);

const toUrl = (raw: string, base?: string): URL | null => {
  try {
    return new URL(raw, base);
  } catch {
    return null;
  }
};

const mailThread = (search: Record<string, string>): CrossLink | null => {
  const threadId = searchThread(search);
  return threadId === undefined ? null : { kind: "mail-thread", threadId };
};

const calendarEvent = (search: Record<string, string>): CrossLink | null => {
  const { date, event } = validateCalendarSearch(search);
  const day = date === undefined ? undefined : localDateFromKey(date);
  return day === undefined || event === undefined
    ? null
    : { kind: "calendar-event", date: day, eventId: event };
};

const fromAppUrl = (url: URL): CrossLink | null => {
  const search = Object.fromEntries(url.searchParams);
  if (MAIL_PATHS.has(url.pathname)) {
    return mailThread(search);
  }
  return url.pathname === "/calendar" ? calendarEvent(search) : null;
};

export const parseCrossLink = (
  raw: string,
  ownHost: string | null = null
): CrossLink | null => {
  const url = toUrl(raw);
  return url !== null && (APP_HOSTS.has(url.host) || url.host === ownHost)
    ? fromAppUrl(url)
    : null;
};

export const crossLinkPath = (link: CrossLink): string =>
  link.kind === "mail-thread"
    ? `/?${new URLSearchParams({ thread: link.threadId })}`
    : `/calendar?${new URLSearchParams({ ...eventSearch(link.date, link.eventId) })}`;

export const parseCrossLinkPath = (raw: unknown): CrossLink | null => {
  const url =
    typeof raw === "string" && raw.startsWith("/")
      ? toUrl(raw, APP_ORIGIN)
      : null;
  return url === null ? null : fromAppUrl(url);
};

export const messageCount = (count: number) => plural(count, "message");

export const eventWhen = (
  { time }: Pick<CalendarEventView, "time">,
  timeZone: string
) => {
  if (time._tag === "Timed") {
    return weekdayClock(time.start, timeZone);
  }
  const day = localDateFromKey(time.startDate);
  return day === undefined
    ? "All day"
    : `${formatLocalDay(day, "EEE")} all day`;
};
