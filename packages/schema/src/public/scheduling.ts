import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { SchedulingApi } from "../api/calendar/scheduling";
import { ConfirmRequest } from "../calendar/invites";
import {
  SchedulingPreferences,
  SlotRequest,
  TimeZone,
} from "../calendar/scheduling";
import { AgentAuthentication } from "./agent-authentication";
import { endpointOf, rpcFrom } from "./rpc";

const MEETING_DRAFT_ID =
  "draftId is draft.id from threads_get on a thread where draft.acceptance is set, meaning someone accepted a time Avazal proposed.";

export class PublicAvailabilityApi extends HttpApiGroup.make("availability")
  .add(
    rpcFrom("availability", "get", endpointOf(SchedulingApi, "preferences"), {
      scope: "calendar:read",
      risk: "read",
      summary: "Read your scheduling preferences",
      description:
        "Returns your time zone, working hours, focus blocks, usual meeting length, buffer between meetings and minimum notice. Hours are minutes after midnight in timeZone. Pass timeZone to fill it in when none is saved yet.",
    }).setPayload(Schema.Struct({ timeZone: Schema.optional(TimeZone) }))
  )
  .add(
    rpcFrom(
      "availability",
      "update",
      endpointOf(SchedulingApi, "updatePreferences"),
      {
        scope: "calendar:write",
        risk: "inApp",
        summary: "Change your scheduling preferences",
        description:
          "Replaces your scheduling preferences with the ones you pass. Read them with availability_get first and change only what you need. Avazal uses them when it proposes meeting times.",
      }
    ).setPayload(SchedulingPreferences)
  )
  .add(
    rpcFrom("availability", "find", endpointOf(SchedulingApi, "suggest"), {
      scope: "calendar:read",
      risk: "read",
      summary: "Find free times for a meeting",
      description:
        "Finds open slots of durationMinutes inside window (at most 31 days) that fit your working hours, focus blocks, buffers and calendar, and the calendars of attendees Avazal can see. Pass attendee email addresses; ones Avazal cannot see come back in unknownAttendees. rejected says why other times were left out.",
    }).setPayload(SlotRequest)
  )
  .middleware(AgentAuthentication) {}

export class PublicMeetingsApi extends HttpApiGroup.make("meetings")
  .add(
    rpcFrom("meetings", "get", endpointOf(SchedulingApi, "meeting"), {
      scope: "calendar:read",
      risk: "read",
      summary: "Read the meeting booked from a reply draft",
      resource: "meetings",
      description: `Returns the start and end of the meeting booked with meetings_book for a reply draft, or null when it is not on your calendar yet. ${MEETING_DRAFT_ID}`,
    }).setPayload(
      Schema.Struct({
        draftId: Schema.String.annotations({
          description:
            "A meeting draft. From meetings_get or availability_find.",
        }),
      })
    )
  )
  .add(
    rpcFrom("meetings", "book", endpointOf(SchedulingApi, "confirm"), {
      scope: "calendar:write",
      risk: "outward",
      summary: "Book a meeting someone accepted",
      description: `Adds the accepted time to your primary calendar and invites attendees, as email addresses. ${MEETING_DRAFT_ID} Fails with MeetingUnavailable when the time is no longer free; set force to book it anyway.`,
    }).setPayload(ConfirmRequest)
  )
  .middleware(AgentAuthentication) {}
