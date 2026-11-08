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

export type Transparency = "opaque" | "transparent";

export type EventResponse = "accepted" | "declined" | "tentative";

export interface HoldEventInput {
  readonly end: Date;
  readonly holdId: string;
  readonly id: string;
  readonly start: Date;
  readonly summary: string;
  readonly transparency: Transparency;
}

export interface WrittenEvent {
  readonly etag: string;
  readonly id: string;
}

export interface EventChanges {
  readonly attendees?: readonly string[];
  readonly conference?: boolean;
  readonly sendUpdates?: "all";
  readonly summary?: string;
  readonly transparency?: Transparency;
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
  readonly deleteEvent: (
    accountId: MailAccountId,
    calendarId: string,
    event: { readonly etag?: string | undefined; readonly id: string }
  ) => Effect.Effect<void, CalendarError | EventChanged>;
  readonly event: (
    accountId: MailAccountId,
    calendarId: string,
    eventId: string
  ) => Effect.Effect<Option.Option<GoogleEvent>, CalendarError>;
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
  readonly insertEvent: (
    accountId: MailAccountId,
    calendarId: string,
    event: HoldEventInput
  ) => Effect.Effect<WrittenEvent, CalendarError>;
  readonly patchEvent: (
    accountId: MailAccountId,
    calendarId: string,
    event: WrittenEvent,
    changes: EventChanges
  ) => Effect.Effect<WrittenEvent, CalendarError | EventChanged>;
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
