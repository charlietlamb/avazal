import type { StoredEventDetail } from "@avazal/calendar/calendar-events";
import { CalendarReads } from "@avazal/calendar/calendar-reads";
import { ContactBook } from "@avazal/contacts/contact-book";
import { AvazalApi } from "@avazal/schema/avazal-api";
import { ServerUnreachable } from "@avazal/schema/errors";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder, HttpApiError } from "@effect/platform";
import { Effect, Option } from "effect";
import { dependencyUnreachable } from "./mail/provider-errors";

const otherPeople = ({ attendees, organizer }: StoredEventDetail) => {
  const mine = new Set(
    attendees.filter(({ self }) => self).map(({ email }) => email)
  );
  const others = attendees
    .filter(({ self }) => !self)
    .map(({ email }) => email);
  return [
    ...new Set(
      organizer === null || mine.has(organizer)
        ? others
        : [organizer, ...others]
    ),
  ];
};

const calendarUnreachable = () =>
  Effect.fail(
    new ServerUnreachable({
      message: "Google Calendar is not reachable right now",
    })
  );

export const CalendarLive = HttpApiBuilder.group(
  AvazalApi,
  "calendar",
  (handlers) =>
    Effect.gen(function* () {
      const reads = yield* CalendarReads;
      const book = yield* ContactBook;

      return handlers
        .handle("listEvents", ({ urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            reads.events(member, urlParams)
          ).pipe(Effect.withSpan("CalendarApi.listEvents"))
        )
        .handle("eventDetail", ({ path }) =>
          Effect.gen(function* () {
            const member = yield* CurrentMember;
            const found = yield* reads.event(member, path.eventId);
            if (found === undefined) {
              return yield* new HttpApiError.NotFound();
            }
            const thread = yield* book.latestThread(member, otherPeople(found));
            return {
              ...found.view,
              calendar: {
                summary: found.calendar.summary,
                color: found.calendar.color,
              },
              organizer: found.organizer,
              attendees: found.attendees,
              description: found.description,
              recurring: found.recurring,
              thread: Option.getOrNull(thread),
            };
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
