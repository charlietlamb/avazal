import type { Occurrence } from "./recurrence";

export type FakeEventTime =
  | { readonly dateTime: string; readonly timeZone?: string }
  | { readonly date: string };

interface FakeAttendee {
  readonly email: string;
  readonly organizer?: boolean;
  readonly responseStatus?: string;
  readonly self?: boolean;
}

export interface FakeEventInput {
  readonly attendees?: readonly FakeAttendee[];
  readonly description?: string;
  readonly end: FakeEventTime;
  readonly eventType?: string;
  readonly extendedProperties?: {
    readonly private?: Readonly<Record<string, string>>;
  };
  readonly hangoutLink?: string;
  readonly location?: string;
  readonly recurrence?: readonly string[];
  readonly start: FakeEventTime;
  readonly summary?: string;
  readonly transparency?: "opaque" | "transparent";
  readonly visibility?: "default" | "public" | "private" | "confidential";
}

export interface FakeEvent extends FakeEventInput {
  readonly calendarId: string;
  readonly etag: string;
  readonly id: string;
  readonly status: "confirmed" | "cancelled";
  readonly updated: string;
  readonly version: number;
}

export interface FakeCalendar {
  readonly id: string;
  readonly primary?: boolean;
  readonly summary: string;
  readonly timeZone?: string;
}

export interface Channel {
  readonly address: string;
  readonly calendarId: string;
  readonly expiration: number;
  readonly id: string;
  messages: number;
  readonly resourceId: string;
  readonly token: string | undefined;
}

interface Listing {
  readonly calendarId: string;
  readonly items: readonly Occurrence[];
  readonly offset: number;
  readonly upTo: number;
}

export interface FakeInvite {
  readonly attendees: readonly string[];
  readonly eventId: string;
}

export interface CalendarState {
  readonly calendars: Map<string, FakeCalendar>;
  readonly channels: Map<string, Channel>;
  delivery: Promise<unknown>;
  epoch: number;
  readonly events: Map<string, FakeEvent>;
  readonly invites: FakeInvite[];
  readonly listings: Map<string, Listing>;
  nextId: number;
  readonly owner: string;
  version: number;
  readonly warn: Warn;
}

export type Warn = (message: string, cause: unknown) => void;

export const makeCalendarState = (
  owner: string,
  warn: Warn
): CalendarState => ({
  calendars: new Map([
    [owner, { id: owner, summary: owner, timeZone: "UTC", primary: true }],
  ]),
  channels: new Map(),
  delivery: Promise.resolve(),
  epoch: 0,
  events: new Map(),
  invites: [],
  listings: new Map(),
  nextId: 0,
  owner,
  version: 0,
  warn,
});

export const CALENDAR_PREFIX = "/calendar/v3";
export const calendarError = (
  code: number,
  reason: string,
  message: string,
  extra: Record<string, string> = {}
) =>
  Response.json(
    {
      error: {
        code,
        message,
        errors: [{ domain: "global", reason, message, ...extra }],
      },
    },
    { status: code }
  );

export const notFound = () => calendarError(404, "notFound", "Not Found");

export const invalidBody = () =>
  calendarError(400, "invalid", "Invalid JSON payload received.");
