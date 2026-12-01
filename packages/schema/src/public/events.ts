import { HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { EventResponse, EventThread } from "../calendar/api";
import {
  Attendee,
  Availability,
  EventKind,
  EventStatus,
} from "../calendar/calendar";
import { MeetingUnavailable } from "../calendar/invites";
import { SlotRequest, Suggestion } from "../calendar/scheduling";
import { ChatWorkspaceId, ConversationId } from "../chat/ids";
import { ServerUnreachable } from "../errors";
import { RecipientLine } from "../mail/sending/recipient";
import { ViewerTimeZone } from "../time/time-zone";
import { AgentAuthentication } from "./agent-authentication";
import { publicId } from "./ids";
import { ItemFields } from "./item";
import { rpc, rpcList } from "./rpc";

export const PublicEvent = Schema.Struct({
  ...ItemFields,
  title: Schema.String,
  start: Schema.NullOr(Schema.String).annotations({
    description:
      "An ISO time, or a YYYY-MM-DD date for an all-day event. null for a meeting not on your calendar yet.",
  }),
  end: Schema.NullOr(Schema.String),
  allDay: Schema.Boolean,
  meetingLink: Schema.NullOr(Schema.String),
  kind: Schema.optional(EventKind),
  availability: Schema.optional(Availability),
  status: Schema.optional(EventStatus),
  calendarId: Schema.optional(
    Schema.String.annotations({
      description:
        "The Google calendar the event is on, as listed under accounts_list provider.",
    })
  ),
  organizer: Schema.optional(Schema.NullOr(Schema.String)),
  attendees: Schema.optional(Schema.Array(Attendee)),
  description: Schema.optional(Schema.NullOr(Schema.String)),
  recurring: Schema.optional(Schema.Boolean),
  thread: Schema.optional(Schema.NullOr(EventThread)).annotations({
    description: "The email thread about the event, as in conversations_get.",
  }),
  conversation: Schema.optional(ConversationId).annotations({
    description: "For a huddle, the channel or DM it happened in.",
  }),
  live: Schema.optional(Schema.Boolean).annotations({
    description: "For a huddle, whether it is happening now.",
  }),
  memberIds: Schema.optional(Schema.Array(Schema.String)).annotations({
    description: "For a huddle, the Slack member ids who joined.",
  }),
  notesFileId: Schema.optional(Schema.NullOr(Schema.String)).annotations({
    description:
      "For a huddle, the notes canvas as <conversation>/<file>, readable with documents_get.",
  }),
}).annotations({
  identifier: "PublicEvent",
  description:
    "A calendar event or Slack huddle. Reading one adds its attendees, description and email thread.",
});
export type PublicEvent = typeof PublicEvent.Type;

const EventRef = publicId({
  description:
    "A cevt_ id from events_list or search_query, or the mdrf_ id of a reply draft someone accepted a time for, from conversations_get.",
});

export class PublicEventsApi extends HttpApiGroup.make("events")
  .add(
    rpcList("events", "list", {
      scope: "events:read",
      risk: "read",
      summary: "List calendar events and huddles",
      description:
        "Events on the calendars you show in Avazal between from and to, at most 62 days apart, earliest first. timeZone (an IANA name such as Europe/London) decides which day all-day events fall on and defaults to UTC. With source slack, or account, Slack huddles in that window are listed too.",
      item: PublicEvent,
      filters: {
        from: Schema.Date,
        to: Schema.Date,
        timeZone: Schema.optional(ViewerTimeZone),
        source: Schema.optional(
          Schema.Literal("google-calendar", "slack")
        ).annotations({ description: "Only calendar events or only huddles." }),
        account: Schema.optional(ChatWorkspaceId).annotations({
          description: "A Slack workspace from accounts_list, for huddles.",
        }),
      },
    }).addError(HttpApiError.NotFound)
  )
  .add(
    rpc("events", "get", {
      scope: "events:read",
      risk: "read",
      summary: "Read an event or booked meeting",
      resource: "events",
      description:
        "An event's time, attendees with their responses, description and email thread. With an mdrf_ reply draft id, the meeting booked for it: start and end are null until it is on your calendar.",
    })
      .setPayload(Schema.Struct({ id: EventRef }))
      .addSuccess(PublicEvent)
      .addError(HttpApiError.NotFound)
  )
  .add(
    rpc("events", "update", {
      scope: "events:write",
      risk: "outward",
      summary: "Accept, decline or tentatively accept an invite",
      description:
        "Sets your RSVP, and the organizer is told. Returns the event with your response in attendees.",
    })
      .setPayload(
        Schema.Struct({
          id: publicId({
            description: "A cevt_ id from events_list.",
          }),
          response: EventResponse,
        })
      )
      .addSuccess(PublicEvent)
      .addError(HttpApiError.NotFound)
      .addError(ServerUnreachable)
  )
  .add(
    rpc("events", "create", {
      scope: "events:write",
      risk: "outward",
      summary: "Book a meeting someone accepted",
      description:
        "Adds the accepted time to your primary calendar and invites attendees, as email addresses. draft is the mdrf_ id of a reply draft whose acceptance is set, from conversations_get. Fails with MeetingUnavailable when the time is no longer free; set force to book it anyway.",
    })
      .setPayload(
        Schema.Struct({
          draft: publicId({
            description: "The mdrf_ id of the reply draft.",
          }),
          attendees: Schema.Array(RecipientLine).pipe(
            Schema.minItems(1),
            Schema.maxItems(50)
          ),
          force: Schema.optional(Schema.Boolean),
        })
      )
      .addSuccess(PublicEvent)
      .addError(MeetingUnavailable)
      .addError(HttpApiError.NotFound)
  )
  .add(
    rpc("events", "find_time", {
      scope: "events:read",
      risk: "read",
      summary: "Find free times for a meeting",
      description:
        "Open slots of durationMinutes inside window (at most 31 days) that fit your working hours, focus blocks, buffers and calendar, and the calendars of attendees Avazal can see. Pass attendee email addresses; ones Avazal cannot see come back in unknownAttendees. rejected says why other times were left out.",
    })
      .setPayload(SlotRequest)
      .addSuccess(Suggestion)
  )
  .middleware(AgentAuthentication) {}
