import type { Transient } from "@avazal/google-sync/errors";
import type {
  CalendarEventView,
  CalendarRange,
  CalendarView,
} from "@avazal/schema/calendar-api";
import type { Session } from "@avazal/schema/principal";
import {
  addDays,
  localDateKey,
  localDateTime,
  parseLocalDate,
  zonedInstant,
} from "@avazal/schema/zoned-time";
import { Context, Effect, Layer } from "effect";
import {
  type CalendarError,
  CalendarProvider,
  type EventChanged,
  type EventResponse,
} from "../ports/calendar-provider";
import { Calendars } from "../repositories/calendars";
import {
  CalendarEvents,
  type StoredEventDetail,
  type ViewerWindow,
} from "../repositories/events";
import { CalendarJobs } from "./calendar-jobs";

export const viewerWindow = ({
  from,
  to,
  timeZone,
}: CalendarRange): ViewerWindow => ({
  from,
  to,
  firstDate: localDateKey(localDateTime(from, timeZone)),
  endDate: localDateKey(
    addDays(localDateTime(new Date(to.getTime() - 1), timeZone), 1)
  ),
});

const startOf = ({ time }: CalendarEventView, timeZone: string) =>
  time._tag === "Timed"
    ? time.start.getTime()
    : zonedInstant(
        { ...parseLocalDate(time.startDate), hour: 0, minute: 0 },
        timeZone
      ).getTime();

export const inViewerOrder = (
  events: readonly CalendarEventView[],
  timeZone: string
) =>
  [...events].sort(
    (left, right) =>
      startOf(left, timeZone) - startOf(right, timeZone) ||
      Number(right.time._tag === "AllDay") -
        Number(left.time._tag === "AllDay") ||
      left.title.localeCompare(right.title)
  );

export interface CalendarReadsShape {
  readonly calendars: (
    viewer: Session
  ) => Effect.Effect<readonly CalendarView[]>;
  readonly event: (
    viewer: Session,
    eventId: string
  ) => Effect.Effect<StoredEventDetail | undefined>;
  readonly events: (
    viewer: Session,
    range: CalendarRange
  ) => Effect.Effect<readonly CalendarEventView[]>;
  readonly respond: (
    viewer: Session,
    eventId: string,
    response: EventResponse
  ) => Effect.Effect<boolean, CalendarError | EventChanged>;
  readonly select: (
    viewer: Session,
    calendarIds: readonly string[]
  ) => Effect.Effect<readonly CalendarView[], Transient>;
}

export class CalendarReads extends Context.Tag(
  "@avazal/calendar/CalendarReads"
)<CalendarReads, CalendarReadsShape>() {}

export const CalendarReadsLive = Layer.effect(
  CalendarReads,
  Effect.gen(function* () {
    const calendars = yield* Calendars;
    const events = yield* CalendarEvents;
    const jobs = yield* CalendarJobs;
    const provider = yield* CalendarProvider;
    return CalendarReads.of({
      event: (viewer, eventId) =>
        events
          .detail(viewer, eventId)
          .pipe(Effect.withSpan("CalendarReads.event")),
      respond: (viewer, eventId, response) =>
        Effect.gen(function* () {
          const found = yield* events.detail(viewer, eventId);
          if (found === undefined) {
            return false;
          }
          yield* provider.respond(
            found.accountId,
            found.calendar.googleId,
            found.googleId,
            response
          );
          yield* jobs.enqueue({
            _tag: "CalendarSync",
            accountId: found.accountId,
            calendarId: found.calendar.googleId,
          });
          return true;
        }).pipe(Effect.withSpan("CalendarReads.respond")),
      calendars: (viewer) =>
        calendars
          .forViewer(viewer)
          .pipe(Effect.withSpan("CalendarReads.calendars")),
      events: (viewer, range) =>
        events.between(viewer, viewerWindow(range)).pipe(
          Effect.map((rows) => inViewerOrder(rows, range.timeZone)),
          Effect.withSpan("CalendarReads.events")
        ),
      select: (viewer, calendarIds) =>
        Effect.gen(function* () {
          const turnedOn = yield* calendars.setSelected(viewer, calendarIds);
          yield* Effect.forEach(
            turnedOn.flatMap(({ accountId, googleId }) =>
              (["CalendarSync", "RenewCalendarWatch"] as const).map((_tag) => ({
                _tag,
                accountId,
                calendarId: googleId,
              }))
            ),
            jobs.enqueue,
            { discard: true }
          );
          return yield* calendars.forViewer(viewer);
        }).pipe(Effect.withSpan("CalendarReads.select")),
    });
  })
);
