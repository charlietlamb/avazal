import { CalendarEventsTable } from "@avazal/contacts/sealed-calendar";
import { SealedTables } from "@avazal/crypto/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  calendarCalendar,
  calendarEvent,
  googleSyncState,
} from "@avazal/db/schema";
import type { SyncBatch } from "@avazal/google-sync/sync-resource";
import { makeId } from "@avazal/ids";
import { MAIL_EVENTS_CHANNEL } from "@avazal/mail/event-log";
import { viewerAccountIds } from "@avazal/mail/viewer";
import {
  CalendarDate,
  type EventKind,
  type EventStatus,
} from "@avazal/schema/calendar";
import type { CalendarEventView } from "@avazal/schema/calendar-api";
import type { Session } from "@avazal/schema/principal";
import { and, count, eq, gt, inArray, lt, or, sql } from "drizzle-orm";
import { Context, Effect, Layer, Option } from "effect";
import type {
  CalendarEvent,
  CalendarEventChange,
} from "../domain/calendar-event";
import {
  type CalendarCursor,
  calendarSyncRow,
  encodeCursor,
  type StoredCalendar,
} from "./calendars";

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

export interface CalendarEventsShape {
  readonly apply: (
    calendar: StoredCalendar,
    batch: EventBatch,
    now: Date
  ) => Effect.Effect<void>;
  readonly between: (
    viewer: Session,
    window: ViewerWindow
  ) => Effect.Effect<readonly CalendarEventView[]>;
  readonly count: (calendarId: string) => Effect.Effect<number>;
}

export class CalendarEvents extends Context.Tag(
  "@avazal/calendar/CalendarEvents"
)<CalendarEvents, CalendarEventsShape>() {}

const timeColumns = ({ time }: CalendarEvent) =>
  time._tag === "Timed"
    ? {
        timeKind: "Timed" as const,
        startsAt: time.start,
        endsAt: time.end,
        timeZone: time.timeZone,
        startDate: null,
        endDate: null,
      }
    : {
        timeKind: "AllDay" as const,
        startsAt: null,
        endsAt: null,
        timeZone: null,
        startDate: time.startDate,
        endDate: time.endDate,
      };

interface EventRow
  extends Omit<
    typeof calendarEvent.$inferSelect,
    "attendees" | "meetingLink" | "organizer" | "title"
  > {
  readonly meetingLink: string | null;
  readonly title: string;
}

const toView = (row: EventRow): CalendarEventView => ({
  id: row.id,
  calendarId: row.calendarId,
  title: row.title,
  time:
    row.timeKind === "Timed"
      ? {
          _tag: "Timed",
          start: row.startsAt ?? new Date(0),
          end: row.endsAt ?? new Date(0),
          timeZone: row.timeZone ?? "UTC",
        }
      : {
          _tag: "AllDay",
          startDate: CalendarDate.make(row.startDate ?? ""),
          endDate: CalendarDate.make(row.endDate ?? ""),
        },
  kind: row.kind as EventKind,
  availability: row.availability,
  status: row.status as EventStatus,
  meetingLink: row.meetingLink,
});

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
  "holdId",
  "recurringEventId",
  "meetingLink",
  "updated",
] as const;

export const CalendarEventsLive = Layer.effect(
  CalendarEvents,
  Effect.gen(function* () {
    const db = yield* Database;
    const sealed = yield* SealedTables;

    return CalendarEvents.of({
      apply: (calendar, batch, now) =>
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
              ...timeColumns(event),
              kind: event.kind,
              availability: event.availability,
              status: event.status,
              title: event.title,
              attendees: event.attendees,
              organizer: event.organizer,
              private: event.private,
              holdId: event.holdId,
              recurringEventId: event.recurringEventId,
              meetingLink: event.meetingLink,
              updated: event.updated,
            }))
          );
          yield* Effect.promise(() =>
            db.transaction(async (tx) => {
              const scoped = eq(calendarEvent.calendarId, calendar.id);
              if (batch.reset) {
                await tx.delete(calendarEvent).where(scoped);
              }
              if (removed.length > 0) {
                await tx
                  .delete(calendarEvent)
                  .where(and(scoped, inArray(calendarEvent.googleId, removed)));
              }
              if (rows.length > 0) {
                await tx
                  .insert(calendarEvent)
                  .values(rows)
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
              await tx
                .update(googleSyncState)
                .set({
                  ...Option.match(batch.cursor, {
                    onNone: () => ({}),
                    onSome: (cursor) => ({
                      cursor: encodeCursor(cursor),
                      backfillCompletedAt: sql`COALESCE(${googleSyncState.backfillCompletedAt}, ${now})`,
                    }),
                  }),
                  lastSyncedAt: now,
                  updatedAt: now,
                })
                .where(calendarSyncRow(calendar));
              await tx.execute(
                sql`SELECT pg_notify(${MAIL_EVENTS_CHANNEL}, ${JSON.stringify({
                  kind: "calendar",
                  accountId: calendar.accountId,
                  organizationId: calendar.organizationId,
                })})`
              );
            })
          );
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
            .select({ event: calendarEvent })
            .from(calendarEvent)
            .innerJoin(
              calendarCalendar,
              eq(calendarCalendar.id, calendarEvent.calendarId)
            )
            .where(
              and(
                inArray(calendarEvent.accountId, viewerAccountIds(db, viewer)),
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
          Effect.flatMap((rows) =>
            sealed.open(
              CalendarEventsTable,
              rows.map(({ event }) => event)
            )
          ),
          Effect.map((rows) => rows.map(toView)),
          Effect.withSpan("CalendarEvents.between")
        ),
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
