import { CalendarReads } from "@avazal/calendar/services/calendar-reads";
import { EventDetails } from "@avazal/calendar/services/event-details";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder, HttpApiError } from "@effect/platform";
import { Effect } from "effect";
import { dependencyUnreachable, unreachable } from "../http/api-errors";

const calendarUnreachable = unreachable(
  "Google Calendar is not reachable right now"
);

export const CalendarApiLive = HttpApiBuilder.group(
  AvazalApi,
  "calendar",
  (handlers) =>
    Effect.gen(function* () {
      const reads = yield* CalendarReads;
      const details = yield* EventDetails;

      return handlers
        .handle("listEvents", ({ urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            reads.events(member, urlParams)
          ).pipe(Effect.withSpan("CalendarApi.listEvents"))
        )
        .handle("eventDetail", ({ path }) =>
          Effect.gen(function* () {
            const found = yield* details.open(
              yield* CurrentMember,
              path.eventId
            );
            if (found === undefined) {
              return yield* new HttpApiError.NotFound();
            }
            return found;
          }).pipe(
            Effect.withSpan("CalendarApi.eventDetail"),
            Effect.annotateLogs({ eventId: path.eventId })
          )
        )
        .handle("respondToEvent", ({ path, payload }) =>
          Effect.gen(function* () {
            const responded = yield* reads.respond(
              yield* CurrentMember,
              path.eventId,
              payload.response
            );
            if (!responded) {
              return yield* new HttpApiError.NotFound();
            }
          }).pipe(
            Effect.catchTags({
              AuthRevoked: calendarUnreachable,
              EventChanged: calendarUnreachable,
              RateLimited: calendarUnreachable,
              Transient: calendarUnreachable,
            }),
            Effect.withSpan("CalendarApi.respondToEvent"),
            Effect.annotateLogs({ eventId: path.eventId })
          )
        )
        .handle("listCalendars", () =>
          Effect.flatMap(CurrentMember, reads.calendars).pipe(
            Effect.withSpan("CalendarApi.listCalendars")
          )
        )
        .handle("selectCalendars", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            reads.select(member, payload.calendarIds)
          ).pipe(
            Effect.catchTag("Transient", dependencyUnreachable),
            Effect.withSpan("CalendarApi.selectCalendars")
          )
        );
    })
);
