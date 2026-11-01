import { objectKind } from "@avazal/refs/object-kinds";
import { type RefKey, refKey } from "@avazal/schema/refs/object-ref";
import type { ObjectSummary } from "@avazal/schema/refs/object-summary";
import { googleEventUrl } from "@avazal/schema/refs/parsers/google-calendar";
import { Effect } from "effect";
import { CalendarEvents, type StoredEventDetail } from "./events";

type EventId = Extract<ObjectSummary, { _tag: "CalendarEvent" }>["id"];

const summaryOf = (event: StoredEventDetail): ObjectSummary => ({
  _tag: "CalendarEvent",
  id: event.view.id as EventId,
  url: googleEventUrl(
    event.googleId,
    event.organizer ?? event.calendar.googleId
  ),
  title: event.view.title,
  time: event.view.time,
  meetingLink: event.view.meetingLink,
});

export const makeCalendarObjectKind = Effect.map(CalendarEvents, (events) =>
  objectKind({
    prefix: "cevt",
    tags: ["CalendarEvent"],
    resolve: (viewer, refs) =>
      events
        .matching(viewer, {
          ids: refs.flatMap((ref) => (ref._tag === "Avazal" ? [ref.id] : [])),
          googleIds: refs.flatMap((ref) =>
            ref._tag === "CalendarEvent" ? [ref.eventId] : []
          ),
        })
        .pipe(
          Effect.map((found) => {
            const pick = (ref: (typeof refs)[number]) =>
              ref._tag === "Avazal"
                ? found.find((event) => event.view.id === ref.id)
                : (found.find(
                    (event) =>
                      event.googleId === ref.eventId &&
                      event.calendar.googleId === ref.calendarId
                  ) ?? found.find((event) => event.googleId === ref.eventId));
            return new Map<RefKey, ObjectSummary>(
              refs.flatMap((ref) => {
                const event = pick(ref);
                return event === undefined
                  ? []
                  : [[refKey(ref), summaryOf(event)]];
              })
            );
          }),
          Effect.withSpan("CalendarObjectKind.resolve")
        ),
  })
);
