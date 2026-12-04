import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Database } from "@avazal/db/client";
import { calendarCalendar, calendarEvent } from "@avazal/db/schema";
import type { SyncBatch } from "@avazal/google-sync/domain/sync-resource";
import {
  notifyAccountChanged,
  type Tx,
} from "@avazal/mail/repositories/sync/events";
import { connectedViewerAccountIds } from "@avazal/mail/repositories/viewer";
import type { CalendarEventView } from "@avazal/schema/calendar/api";
import type { Attendee } from "@avazal/schema/calendar/calendar";
import { makeId } from "@avazal/schema/ids/make-id";
import {
  type MailAccountId,
  toMailAccountId,
} from "@avazal/schema/mail/events";
import type { Session } from "@avazal/schema/principal";
import { and, count, eq, gt, inArray, lt, or, sql } from "drizzle-orm";
import { Array as Arr, Context, Effect, Layer, Option } from "effect";
import type { CalendarEventChange } from "../domain/calendar-event";
import {
  type CalendarCursor,
  cursorColumns,
  cursorUnchanged,
  type StoredCalendar,
} from "./calendars";
import {
  storedEventTime,
  storedEventTimeColumns,
  storedEventTimeFields,
} from "./event-time-columns";
import { CalendarCalendars, CalendarEventsTable } from "./sealed-calendar";

export type EventBatch = SyncBatch<
  CalendarCursor,
  readonly CalendarEventChange[]
>;

export interface ViewerWindow {
  readonly endDate: string;
  readonly firstDate: string;
  readonly from: Date;
  readonly to: Date;
}

export interface StoredEventDetail {
  readonly accountId: MailAccountId;
  readonly attendees: readonly Attendee[];
  readonly calendar: {
    readonly color: string | null;
    readonly googleId: string;
    readonly summary: string;
  };
  readonly description: string | null;
  readonly googleId: string;
  readonly organizer: string | null;
  readonly recurring: boolean;
  readonly view: CalendarEventView;
}

export interface EventMatch {
  readonly googleIds: readonly string[];
  readonly ids: readonly string[];
}

export interface CalendarEventsShape {
  readonly apply: (
    calendar: StoredCalendar,
    batch: EventBatch
  ) => Effect.Effect<void>;
  readonly between: (
    viewer: Session,
    window: ViewerWindow
  ) => Effect.Effect<readonly CalendarEventView[]>;
  readonly count: (calendarId: string) => Effect.Effect<number>;
  readonly detail: (
    viewer: Session,
    eventId: string
  ) => Effect.Effect<StoredEventDetail | undefined>;
  readonly matching: (
    viewer: Session,
    match: EventMatch
  ) => Effect.Effect<readonly StoredEventDetail[]>;
}

export class CalendarEvents extends Context.Tag(
  "@avazal/calendar/CalendarEvents"
)<CalendarEvents, CalendarEventsShape>() {}

const eventViewFields = {
  id: calendarEvent.id,
  organizationId: calendarEvent.organizationId,
  googleId: calendarEvent.googleId,
  calendarId: calendarEvent.calendarId,
  title: calendarEvent.title,
  kind: calendarEvent.kind,
  availability: calendarEvent.availability,
  status: calendarEvent.status,
  meetingLink: calendarEvent.meetingLink,
  ...storedEventTimeFields,
};

type OpenEventViewRow = Pick<
  typeof calendarEvent.$inferSelect,
  Exclude<keyof typeof eventViewFields, "title" | "meetingLink">
> &
  Pick<CalendarEventView, "title" | "meetingLink">;

const toView = (row: OpenEventViewRow): CalendarEventView[] => {
  const time = storedEventTime(row);
  return time
    ? [
        {
          id: row.id,
          calendarId: row.calendarId,
          title: row.title,
          time,
          kind: row.kind,
          availability: row.availability,
          status: row.status,
          meetingLink: row.meetingLink,
        },
      ]
    : [];
};

const INSERT_CHUNK = 1000;

const writeCursor = async (
  tx: Tx,
  calendar: StoredCalendar,
  cursor: Option.Option<CalendarCursor>
) => {
  if (Option.isNone(cursor)) {
    return false;
  }
  const written = await tx
    .update(calendarCalendar)
    .set(cursorColumns(cursor.value))
    .where(
      and(
        eq(calendarCalendar.id, calendar.id),
        cursorUnchanged(calendar.cursor)
      )
    )
    .returning({ id: calendarCalendar.id });
  return written.length === 0;
};

const UPDATED_COLUMNS = [
  "etag",
  "timeKind",
  "startsAt",
  "endsAt",
  "timeZone",
  "startDate",
  "endDate",
  "kind",
  "availability",
  "status",
  "title",
  "attendees",
  "private",
  "organizer",
  "recurringEventId",
  "meetingLink",
  "description",
  "remoteUpdatedAt",
] as const;

export const CalendarEventsLive = Layer.effect(
  CalendarEvents,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;

    const matching = (viewer: Session, match: EventMatch) =>
      Effect.gen(function* () {
        const rows = yield* Effect.promise(() =>
          db
            .select({
              event: calendarEvent,
              calendar: {
                id: calendarCalendar.id,
                organizationId: calendarCalendar.organizationId,
                accountId: calendarCalendar.accountId,
                googleId: calendarCalendar.googleId,
                summary: calendarCalendar.summary,
                color: calendarCalendar.color,
              },
            })
            .from(calendarEvent)
            .innerJoin(
              calendarCalendar,
              eq(calendarCalendar.id, calendarEvent.calendarId)
            )
            .where(
              and(
                or(
                  inArray(calendarEvent.id, [...match.ids]),
                  inArray(calendarEvent.googleId, [...match.googleIds])
                ),
                inArray(
                  calendarEvent.accountId,
                  connectedViewerAccountIds(db, viewer)
                )
              )
            )
        );
        const events = yield* sealed.open(
          CalendarEventsTable,
          rows.map(({ event }) => event)
        );
        const calendars = new Map(
          (yield* sealed.open(
            CalendarCalendars,
            rows.map(({ calendar }) => calendar)
          )).map((calendar) => [calendar.id, calendar])
        );
        return events.flatMap((event): StoredEventDetail[] => {
          const calendar = calendars.get(event.calendarId);
          const [view] = toView(event);
          return calendar === undefined || view === undefined
            ? []
            : [
                {
                  accountId: toMailAccountId(event.accountId),
                  attendees: event.attendees,
                  calendar: {
                    color: calendar.color,
                    googleId: calendar.googleId,
                    summary: calendar.summary,
                  },
                  description: event.description,
                  googleId: event.googleId,
                  organizer: event.organizer,
                  recurring: event.recurringEventId !== null,
                  view,
                },
              ];
        });
      }).pipe(Effect.withSpan("CalendarEvents.matching"));

    return CalendarEvents.of({
      apply: (calendar, batch) =>
        Effect.gen(function* () {
          const upserts = batch.changes.flatMap((change) =>
            change._tag === "Upsert" ? [change.event] : []
          );
          const removed = batch.changes.flatMap((change) =>
            change._tag === "Removed" ? [change.googleId] : []
          );
          const ids = yield* Effect.forEach(upserts, () => makeId("cevt"));
          const rows = yield* sealed.seal(
            CalendarEventsTable,
            upserts.map((event, index) => ({
              id: ids[index] as string,
              organizationId: calendar.organizationId,
              accountId: calendar.accountId,
              calendarId: calendar.id,
              googleId: event.googleId,
              etag: event.etag,
              ...storedEventTimeColumns(event.time),
              kind: event.kind,
              availability: event.availability,
              status: event.status,
              title: event.title,
              attendees: event.attendees,
              organizer: event.organizer,
              private: event.private,
              recurringEventId: event.recurringEventId,
              meetingLink: event.meetingLink,
              description: event.description,
              remoteUpdatedAt: event.remoteUpdatedAt,
            }))
          );
          const cursorSuperseded = yield* Effect.promise(() =>
            db.transaction(async (tx) => {
              const scoped = eq(calendarEvent.calendarId, calendar.id);
              if (batch.reset) {
                const present = sql.param(
                  upserts.map(({ googleId }) => googleId)
                );
                await tx.delete(calendarEvent).where(
                  and(
                    scoped,
                    sql`not exists (
                        select 1 from unnest(${present}::text[]) as listed(google_id)
                        where listed.google_id = ${calendarEvent.googleId}
                      )`
                  )
                );
              } else if (removed.length > 0) {
                await tx
                  .delete(calendarEvent)
                  .where(and(scoped, inArray(calendarEvent.googleId, removed)));
              }
              for (const chunk of Arr.chunksOf(rows, INSERT_CHUNK)) {
                await tx
                  .insert(calendarEvent)
                  .values(chunk)
                  .onConflictDoUpdate({
                    target: [calendarEvent.calendarId, calendarEvent.googleId],
                    set: Object.fromEntries(
                      UPDATED_COLUMNS.map((key) => [
                        key,
                        sql.raw(`excluded."${calendarEvent[key].name}"`),
                      ])
                    ),
                  });
              }
              const superseded = await writeCursor(tx, calendar, batch.cursor);
              await notifyAccountChanged(tx, {
                kind: "calendar",
                accountId: calendar.accountId,
                organizationId: calendar.organizationId,
              });
              return superseded;
            })
          );
          if (cursorSuperseded) {
            yield* Effect.logInfo("calendar cursor changed during sync").pipe(
              Effect.annotateLogs({ calendarId: calendar.googleId })
            );
          }
        }).pipe(
          Effect.withSpan("CalendarEvents.apply"),
          Effect.annotateLogs({
            accountId: calendar.accountId,
            changes: batch.changes.length,
          })
        ),
      between: (viewer, window) =>
        Effect.promise(() =>
          db
            .select(eventViewFields)
            .from(calendarEvent)
            .innerJoin(
              calendarCalendar,
              eq(calendarCalendar.id, calendarEvent.calendarId)
            )
            .where(
              and(
                inArray(
                  calendarEvent.accountId,
                  connectedViewerAccountIds(db, viewer)
                ),
                eq(calendarCalendar.selected, true),
                or(
                  and(
                    eq(calendarEvent.timeKind, "Timed"),
                    lt(calendarEvent.startsAt, window.to),
                    gt(calendarEvent.endsAt, window.from)
                  ),
                  and(
                    eq(calendarEvent.timeKind, "AllDay"),
                    lt(calendarEvent.startDate, window.endDate),
                    gt(calendarEvent.endDate, window.firstDate)
                  )
                )
              )
            )
        ).pipe(
          Effect.flatMap((rows) => sealed.open(CalendarEventsTable, rows)),
          Effect.map((rows) => rows.flatMap(toView)),
          Effect.withSpan("CalendarEvents.between")
        ),
      detail: (viewer, eventId) =>
        matching(viewer, { ids: [eventId], googleIds: [] }).pipe(
          Effect.map(([found]) => found),
          Effect.withSpan("CalendarEvents.detail")
        ),
      matching,
      count: (calendarId) =>
        Effect.promise(() =>
          db
            .select({ total: count() })
            .from(calendarEvent)
            .where(eq(calendarEvent.calendarId, calendarId))
        ).pipe(
          Effect.map(([row]) => row?.total ?? 0),
          Effect.withSpan("CalendarEvents.count")
        ),
    });
  })
);
