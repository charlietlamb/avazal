import { ContactBook } from "@avazal/contacts/contact-book";
import type { CalendarEventDetail } from "@avazal/schema/calendar-api";
import type { Session } from "@avazal/schema/principal";
import { Context, Effect, Layer, Option } from "effect";
import { otherPeople } from "../domain/other-people";
import { CalendarReads } from "./calendar-reads";

export interface EventDetailsShape {
  readonly open: (
    viewer: Session,
    eventId: string
  ) => Effect.Effect<CalendarEventDetail | undefined>;
}

export class EventDetails extends Context.Tag("@avazal/calendar/EventDetails")<
  EventDetails,
  EventDetailsShape
>() {}

export const EventDetailsLive = Layer.effect(
  EventDetails,
  Effect.gen(function* () {
    const reads = yield* CalendarReads;
    const book = yield* ContactBook;

    const open = (viewer: Session, eventId: string) =>
      Effect.gen(function* () {
        const found = yield* reads.event(viewer, eventId);
        if (found === undefined) {
          return;
        }
        const thread = yield* book.latestThread(viewer, otherPeople(found));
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
        Effect.withSpan("EventDetails.open"),
        Effect.annotateLogs({ eventId })
      );

    return EventDetails.of({ open });
  })
);
