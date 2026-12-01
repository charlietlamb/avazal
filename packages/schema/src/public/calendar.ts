import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { CalendarApi } from "../api/calendar/calendar";
import {
  CalendarEventView,
  CalendarSelection,
  CalendarView,
  EventResponse,
} from "../calendar/api";
import { ViewerTimeZone } from "../time/time-zone";
import { AgentAuthentication } from "./agent-authentication";
import { endpointOf, rpcFrom, rpcList } from "./rpc";

const EVENT_ID =
  "eventId is an event's id from events_list, or a CalendarEvent result from search_query.";

const EventRef = Schema.Struct({
  eventId: Schema.String.annotations({
    description:
      "A calendar event, the eventId events_get and events_respond take. From events_list.",
  }),
});

export class PublicEventsApi extends HttpApiGroup.make("events")
  .add(
    rpcList("events", "list", endpointOf(CalendarApi, "listEvents"), {
      scope: "calendar:read",
      risk: "read",
      summary: "List calendar events",
      description:
        "Lists events on the calendars you show in Avazal between from and to, at most 62 days apart, earliest first. timeZone (an IANA name such as Europe/London) decides which day all-day events fall on and defaults to UTC. Each item's id is the eventId the other events_ operations take.",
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
      description: `Returns an event's time, attendees with their responses, description, and the email threads about it. ${EVENT_ID}`,
    }).setPayload(EventRef)
  )
  .add(
    rpcFrom("events", "respond", endpointOf(CalendarApi, "respondToEvent"), {
      scope: "calendar:write",
      risk: "outward",
      summary: "Accept, decline or tentatively accept an invite",
      description: `Sets your RSVP to accepted, declined or tentative, and the organizer is told. ${EVENT_ID}`,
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
      description:
        "Lists every calendar in your connected accounts, primary calendars first, then by name. selected says whether Avazal shows its events; change it with calendars_select.",
      item: CalendarView,
    })
  )
  .add(
    rpcFrom("calendars", "select", endpointOf(CalendarApi, "selectCalendars"), {
      scope: "calendar:write",
      risk: "inApp",
      summary: "Choose which calendars Avazal shows",
      description:
        "Shows exactly the calendars in calendarIds and hides the rest, then returns every calendar. calendarIds are ids from calendars_list. events_list only reads shown calendars.",
    }).setPayload(CalendarSelection)
  )
  .middleware(AgentAuthentication) {}
