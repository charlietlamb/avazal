import type { CalendarEventView } from "@avazal/schema/calendar-api";
import { type LocalDate, localDateKey } from "@avazal/schema/zoned-time";
import { formatIn } from "@avazal/ui/lib/format-date";
import { localDateFromKey } from "@/calendar/calendar-layout";
import { validateCalendarSearch } from "@/calendar/calendar-search";
import { validateMailSearch } from "@/mail/mail-search";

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

const MAIL_PATHS: ReadonlySet<string> = new Set(["/", "/inbox"]);

const toUrl = (raw: string): URL | null => {
  try {
    return new URL(raw);
  } catch {
    return null;
  }
};

const calendarEvent = (
  dateKey: string | undefined,
  eventId: string | null | undefined
): CrossLink | null => {
  const date = dateKey === undefined ? undefined : localDateFromKey(dateKey);
  if (date === undefined || !eventId) {
    return null;
  }
  return { kind: "calendar-event", date, eventId };
};

export const parseCrossLink = (
  raw: string,
  ownHost: string | null = null
): CrossLink | null => {
  const url = toUrl(raw);
  if (url === null || !(APP_HOSTS.has(url.host) || url.host === ownHost)) {
    return null;
  }
  const search = Object.fromEntries(url.searchParams);
  if (MAIL_PATHS.has(url.pathname)) {
    const threadId = validateMailSearch({
      __TSearchSchemaInput__: "TSearchSchemaInput",
      ...search,
    }).thread;
    return threadId === undefined ? null : { kind: "mail-thread", threadId };
  }
  if (url.pathname === "/calendar") {
    return calendarEvent(
      validateCalendarSearch(search).date,
      url.searchParams.get("event")
    );
  }
  return null;
};

const PARAM = /^(mail|event):(.+)$/;
const EVENT_PARAM = /^(\d{4}-\d{2}-\d{2}):(.+)$/;

export const crossLinkParam = (link: CrossLink): string =>
  link.kind === "mail-thread"
    ? `mail:${link.threadId}`
    : `event:${localDateKey(link.date)}:${link.eventId}`;

export const parseCrossLinkParam = (raw: unknown): CrossLink | null => {
  const match = typeof raw === "string" ? PARAM.exec(raw) : null;
  if (match === null) {
    return null;
  }
  const [, kind, rest = ""] = match;
  if (kind === "mail") {
    return { kind: "mail-thread", threadId: rest };
  }
  const event = EVENT_PARAM.exec(rest);
  return calendarEvent(event?.[1], event?.[2]);
};

export const messageCount = (count: number) =>
  count === 1 ? "1 message" : `${count} messages`;

export const eventWhen = (
  { time }: Pick<CalendarEventView, "time">,
  timeZone: string
) =>
  time._tag === "Timed"
    ? formatIn(time.start, "EEE h:mm a", timeZone)
    : `${formatIn(Date.parse(`${time.startDate}T00:00:00Z`), "EEE", "UTC")} all day`;
