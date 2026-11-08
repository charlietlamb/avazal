import type { CalendarEventView } from "@avazal/schema/calendar/api";
import { objectKind, summariesByRef } from "@avazal/schema/refs/object-kinds";
import type { ObjectSummary } from "@avazal/schema/refs/object-summary";
import { googleEventUrl } from "@avazal/schema/refs/parsers/google-calendar";
import { matchesTitle, typeAheadQuery } from "@avazal/schema/refs/title-match";
import { Clock, Effect } from "effect";
import { CalendarEvents, type StoredEventDetail } from "./events";

const DAY_MS = 86_400_000;
const SEARCH_PAST_DAYS = 60;
const SEARCH_FUTURE_DAYS = 120;

const startOf = ({ time }: CalendarEventView) =>
  time._tag === "Timed"
    ? time.start.getTime()
    : Date.parse(`${time.startDate}T00:00:00Z`);

const dateKey = (at: Date) => at.toISOString().slice(0, 10);

const searchWindow = (now: number) => {
  const from = new Date(now - SEARCH_PAST_DAYS * DAY_MS);
  const to = new Date(now + SEARCH_FUTURE_DAYS * DAY_MS);
  return { from, to, firstDate: dateKey(from), endDate: dateKey(to) };
};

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
    search: (viewer, text, limit) =>
      Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        const wanted = typeAheadQuery(text);
        const found = yield* events.between(viewer, searchWindow(now));
        return found
          .filter(({ title }) => matchesTitle(wanted, title))
          .sort(
            (a, b) => Math.abs(startOf(a) - now) - Math.abs(startOf(b) - now)
          )
          .filter(
            (event, index, sorted) =>
              sorted.findIndex(({ title }) => title === event.title) === index
          )
          .slice(0, limit)
          .map(({ id }) => id as EventId);
      }).pipe(Effect.withSpan("CalendarObjectKind.search")),
    resolve: (viewer, refs) =>
      events
        .matching(viewer, {
          ids: refs.flatMap((ref) => (ref._tag === "Avazal" ? [ref.id] : [])),
          googleIds: refs.flatMap((ref) =>
            ref._tag === "CalendarEvent" ? [ref.eventId] : []
          ),
        })
        .pipe(
          Effect.map((found) =>
            summariesByRef(refs, (ref) => {
              const event =
                ref._tag === "Avazal"
                  ? found.find(({ view }) => view.id === ref.id)
                  : (found.find(
                      ({ googleId, calendar }) =>
                        googleId === ref.eventId &&
                        calendar.googleId === ref.calendarId
                    ) ??
                    found.find(({ googleId }) => googleId === ref.eventId));
              return event && summaryOf(event);
            })
          ),
          Effect.withSpan("CalendarObjectKind.resolve")
        ),
  })
);
