import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { CalendarApi } from "../api/calendar/calendar";
import {
  CalendarEventView,
  CalendarView,
  EventResponse,
} from "../calendar/api";
import { ViewerTimeZone } from "../time/time-zone";
import { AgentAuthentication } from "./agent-authentication";
import { endpointOf, rpcFrom, rpcList } from "./rpc";

const EventRef = Schema.Struct({ eventId: Schema.String });

export class PublicEventsApi extends HttpApiGroup.make("events")
  .add(
    rpcList("events", "list", endpointOf(CalendarApi, "listEvents"), {
      scope: "calendar:read",
      risk: "read",
      summary: "List calendar events",
      description:
        "Events on your selected calendars between from and to (at most 62 days apart), earliest first.",
      item: CalendarEventView,
      filters: {
        from: Schema.Date,
        to: Schema.Date,
        timeZone: Schema.optional(ViewerTimeZone),
      },
    })
  )
  .add(
    rpcFrom("events", "get", endpointOf(CalendarApi, "eventDetail"), {
      scope: "calendar:read",
      risk: "read",
      summary: "Read a calendar event",
      resource: "events",
      description: "Attendees, description, and the email threads about it.",
    }).setPayload(EventRef)
  )
  .add(
    rpcFrom("events", "respond", endpointOf(CalendarApi, "respondToEvent"), {
      scope: "calendar:write",
      risk: "outward",
      summary: "Accept, decline or tentatively accept an invite",
    }).setPayload(
      Schema.Struct({ ...EventRef.fields, response: EventResponse })
    )
  )
  .middleware(AgentAuthentication) {}

export class PublicCalendarsApi extends HttpApiGroup.make("calendars")
  .add(
    rpcList("calendars", "list", endpointOf(CalendarApi, "listCalendars"), {
      scope: "calendar:read",
      risk: "read",
      summary: "List calendars",
      description: "Primary calendars first, then by name.",
      item: CalendarView,
    })
  )
  .middleware(AgentAuthentication) {}
