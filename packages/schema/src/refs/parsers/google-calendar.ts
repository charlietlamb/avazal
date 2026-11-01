import type { ObjectRef } from "../object-ref";
import { httpsUrl } from "./url";

const HOSTS: ReadonlySet<string> = new Set([
  "calendar.google.com",
  "www.google.com",
]);
const EDIT = /\/(?:eventedit|event)\/([^/]+)$/;

const BASE64_URL_CHARS = /[-_]/g;
const PADDING = /=+$/;

const decodeEid = (eid: string) => {
  try {
    const [eventId, calendarId] = atob(
      eid.replace(BASE64_URL_CHARS, (char) => (char === "-" ? "+" : "/"))
    ).split(" ");
    return eventId ? { eventId, calendarId: calendarId || null } : null;
  } catch {
    return null;
  }
};

export const googleEventUrl = (eventId: string, calendarId: string) =>
  `https://www.google.com/calendar/event?eid=${btoa(`${eventId} ${calendarId}`).replace(PADDING, "")}`;

export const parseGoogleCalendar = (raw: string): ObjectRef | null => {
  const url = httpsUrl(raw);
  if (url === null || !HOSTS.has(url.hostname)) {
    return null;
  }
  if (!url.pathname.startsWith("/calendar")) {
    return null;
  }
  const eid = url.searchParams.get("eid") ?? EDIT.exec(url.pathname)?.[1];
  const decoded = eid === undefined ? null : decodeEid(eid);
  return decoded === null ? null : { _tag: "CalendarEvent", ...decoded };
};
