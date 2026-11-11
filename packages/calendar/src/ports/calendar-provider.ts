import type { MailAccountId } from "@avazal/schema/mail/events";
import type {
  AuthRevoked,
  RateLimited,
  Transient,
} from "@avazal/schema/providers/errors";
import { Context, type Effect, type Option, Schema } from "effect";
import type { GoogleEvent } from "../domain/calendar-event";

export class SyncTokenExpired extends Schema.TaggedError<SyncTokenExpired>()(
  "SyncTokenExpired",
  {}
) {}

export class EventChanged extends Schema.TaggedError<EventChanged>()(
  "EventChanged",
  { eventId: Schema.String }
) {}

export type CalendarError = AuthRevoked | RateLimited | Transient;

export type EventResponse = "accepted" | "declined" | "tentative";

/* Inserted with a Meet link and invites sent to every attendee. */
export interface MeetingInput {
  readonly attendees: readonly string[];
  readonly end: Date;
  readonly id: string;
  readonly start: Date;
  readonly summary: string;
}

export interface WrittenEvent {
  readonly etag: string;
  readonly id: string;
}

export interface CalendarListEntry {
  readonly color: string | null;
  readonly googleId: string;
  readonly primary: boolean;
  readonly selected: boolean;
  readonly summary: string;
  readonly timeZone: string;
}

export type EventsQuery =
  | { readonly _tag: "Window"; readonly timeMin: Date; readonly timeMax: Date }
  | { readonly _tag: "SyncToken"; readonly syncToken: string };

export interface EventsPage {
  readonly items: readonly GoogleEvent[];
  readonly nextPageToken: Option.Option<string>;
  readonly nextSyncToken: Option.Option<string>;
}

export interface ChannelRequest {
  readonly address: string;
  readonly id: string;
  readonly token: string;
}

export interface CalendarChannel {
  readonly expiresAt: Date;
  readonly id: string;
  readonly resourceId: string;
}

export interface BusyWindow {
  readonly timeMax: Date;
  readonly timeMin: Date;
}

export interface BusyRange {
  readonly end: Date;
  readonly start: Date;
}

export interface CalendarProviderShape {
  readonly calendars: (
    accountId: MailAccountId
  ) => Effect.Effect<readonly CalendarListEntry[], CalendarError>;
  readonly events: (
    accountId: MailAccountId,
    calendarId: string,
    query: EventsQuery,
    pageToken: Option.Option<string>
  ) => Effect.Effect<EventsPage, CalendarError | SyncTokenExpired>;
  readonly freeBusy: (
    accountId: MailAccountId,
    calendarIds: readonly string[],
    window: BusyWindow
  ) => Effect.Effect<ReadonlyMap<string, readonly BusyRange[]>, CalendarError>;
  readonly insertMeeting: (
    accountId: MailAccountId,
    calendarId: string,
    meeting: MeetingInput
  ) => Effect.Effect<WrittenEvent, CalendarError>;
  readonly respond: (
    accountId: MailAccountId,
    calendarId: string,
    eventId: string,
    response: EventResponse
  ) => Effect.Effect<void, CalendarError | EventChanged>;
  readonly stop: (
    accountId: MailAccountId,
    channel: Pick<CalendarChannel, "id" | "resourceId">
  ) => Effect.Effect<void, CalendarError>;
  readonly watch: (
    accountId: MailAccountId,
    calendarId: string,
    channel: ChannelRequest
  ) => Effect.Effect<CalendarChannel, CalendarError>;
}

export class CalendarProvider extends Context.Tag(
  "@avazal/calendar/CalendarProvider"
)<CalendarProvider, CalendarProviderShape>() {}
