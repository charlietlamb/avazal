import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { CalendarApi, EventResponse } from "../calendar/api";
import { ViewerTimeZone } from "../time/time-zone";
import { AgentAuthentication } from "./agent-authentication";
import { endpointOf, rpcFrom } from "./rpc";

const EventRef = Schema.Struct({ eventId: Schema.String });

export class PublicEventsApi extends HttpApiGroup.make("events")
  .add(
    rpcFrom("events", "list", endpointOf(CalendarApi, "listEvents"), {
      scope: "calendar:read",
      summary: "List calendar events",
      description:
        "Events on your selected calendars between from and to (at most 62 days apart).",
    }).setPayload(
      Schema.Struct({
        from: Schema.Date,
        to: Schema.Date,
        timeZone: Schema.optional(ViewerTimeZone),
      })
    )
  )
  .add(
    rpcFrom("events", "get", endpointOf(CalendarApi, "eventDetail"), {
      scope: "calendar:read",
      summary: "Read a calendar event",
      description: "Attendees, description, and the email threads about it.",
    }).setPayload(EventRef)
  )
  .add(
    rpcFrom("events", "respond", endpointOf(CalendarApi, "respondToEvent"), {
      scope: "calendar:write",
      summary: "Accept, decline or tentatively accept an invite",
    }).setPayload(
      Schema.Struct({ ...EventRef.fields, response: EventResponse })
    )
  )
  .middleware(AgentAuthentication) {}

export class PublicCalendarsApi extends HttpApiGroup.make("calendars")
  .add(
    rpcFrom("calendars", "list", endpointOf(CalendarApi, "listCalendars"), {
      scope: "calendar:read",
      summary: "List calendars",
    })
  )
  .middleware(AgentAuthentication) {}
