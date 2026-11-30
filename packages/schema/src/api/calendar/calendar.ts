import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import {
  CalendarEventDetail,
  CalendarEventView,
  CalendarRange,
  CalendarSelection,
  CalendarView,
  EventResponseChange,
} from "../../calendar/api";
import { ServerUnreachable } from "../../errors";
import { FeatureAccess } from "../workspace-features";

const EventPath = Schema.Struct({ eventId: Schema.String });

export class CalendarApi extends HttpApiGroup.make("calendar")
  .add(
    HttpApiEndpoint.get("listEvents", "/v1/calendar/events")
      .setUrlParams(CalendarRange)
      .addSuccess(Schema.Array(CalendarEventView))
  )
  .add(
    HttpApiEndpoint.get("eventDetail", "/v1/calendar/events/:eventId")
      .setPath(EventPath)
      .addSuccess(CalendarEventDetail)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.put(
      "respondToEvent",
      "/v1/calendar/events/:eventId/response"
    )
      .setPath(EventPath)
      .setPayload(EventResponseChange)
      .addSuccess(Schema.Void)
      .addError(HttpApiError.NotFound)
      .addError(ServerUnreachable)
  )
  .add(
    HttpApiEndpoint.get("listCalendars", "/v1/calendar/calendars").addSuccess(
      Schema.Array(CalendarView)
    )
  )
  .add(
    HttpApiEndpoint.put("selectCalendars", "/v1/calendar/calendars/selection")
      .setPayload(CalendarSelection)
      .addSuccess(Schema.Array(CalendarView))
      .addError(ServerUnreachable)
  )
  .middleware(FeatureAccess("calendar")) {}
