import type { StoredEventDetail } from "@avazal/calendar/calendar-events";
import { CalendarReads } from "@avazal/calendar/calendar-reads";
import { ContactBook } from "@avazal/contacts/contact-book";
import type { EventResponseChange } from "@avazal/schema/calendar-api";
import { ServerUnreachable } from "@avazal/schema/errors";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiError } from "@effect/platform";
import { Effect, Option } from "effect";

interface EventCall {
  readonly path: { readonly eventId: string };
}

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

export const calendarEventDetail = ({ path }: EventCall) =>
  Effect.gen(function* () {
    const member = yield* CurrentMember;
    const found = yield* (yield* CalendarReads).event(member, path.eventId);
    if (found === undefined) {
      return yield* new HttpApiError.NotFound();
    }
    const thread = yield* (yield* ContactBook).latestThread(
      member,
      otherPeople(found)
    );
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
  }).pipe(Effect.withSpan("CalendarApi.eventDetail"));

const unreachable = () =>
  Effect.fail(
    new ServerUnreachable({
      message: "Google Calendar is not reachable right now",
    })
  );

export const respondToCalendarEvent = ({
  path,
  payload,
}: EventCall & { readonly payload: EventResponseChange }) =>
  Effect.gen(function* () {
    const responded = yield* (yield* CalendarReads).respond(
      yield* CurrentMember,
      path.eventId,
      payload.response
    );
    if (!responded) {
      return yield* new HttpApiError.NotFound();
    }
  }).pipe(
    Effect.catchTags({
      AuthRevoked: unreachable,
      EventChanged: unreachable,
      RateLimited: unreachable,
      Transient: unreachable,
    }),
    Effect.withSpan("CalendarApi.respondToEvent")
  );
