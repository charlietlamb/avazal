import {
  CalendarProvider,
  type EventChanges,
} from "@avazal/calendar/calendar-provider";
import { Database } from "@avazal/db/client";
import {
  calendarCalendar,
  calendarEvent,
  calendarHold,
  mailAccount,
  mailDraft,
  mailThread,
} from "@avazal/db/schema";
import { makeId } from "@avazal/ids";
import { hasCapability } from "@avazal/schema/deliverability";
import {
  type Hold,
  type HoldExpiry,
  HoldStateTag,
  HoldsUnavailable,
} from "@avazal/schema/holds";
import type { ProposedSlot } from "@avazal/schema/mail-ai";
import { ProposedSlots } from "@avazal/schema/meeting";
import { and, asc, eq, inArray, lte, notExists } from "drizzle-orm";
import {
  Clock,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  Schema,
} from "effect";
import { holdEventId, holdTitle, moveHold } from "../domain/hold";
import { Preferences } from "../preferences";
import { readGmailAccounts } from "../repositories/calendar-busy";

export interface HoldsShape {
  readonly confirm: (
    userId: string,
    draftId: string,
    slot: ProposedSlot,
    meeting: EventChanges
  ) => Effect.Effect<Hold, HoldsUnavailable>;
  readonly expire: () => Effect.Effect<number>;
  readonly forDraft: (
    userId: string,
    draftId: string
  ) => Effect.Effect<readonly Hold[]>;
  readonly hold: (
    userId: string,
    draftId: string,
    expiry: HoldExpiry
  ) => Effect.Effect<readonly Hold[], HoldsUnavailable>;
  readonly reconcile: (accountId: string) => Effect.Effect<void>;
  readonly releaseDraft: (draftId: string) => Effect.Effect<void>;
}

export class Holds extends Context.Tag("@avazal/scheduling/Holds")<
  Holds,
  HoldsShape
>() {}

type HoldRow = typeof calendarHold.$inferSelect;

const EXPIRY: Readonly<Record<HoldExpiry, Duration.DurationInput>> = {
  "1d": "1 day",
  "3d": "3 days",
  "1w": "7 days",
};

const FINISHED: readonly HoldStateTag[] = ["Failed", "Released", "Expired"];
const LIVE: readonly HoldStateTag[] = ["Requested", "Held"];

const decodeState = Schema.decodeUnknownSync(HoldStateTag);
const decodeProposed = Schema.decodeUnknownOption(ProposedSlots);

const toHold = (row: HoldRow): Hold => ({
  id: row.id,
  start: row.slotStart,
  end: row.slotEnd,
  label: row.label,
  state: decodeState(row.state),
  expiresAt: row.expiresAt,
});

const unavailable = (reason: HoldsUnavailable["reason"]) =>
  new HoldsUnavailable({ reason });

export const HoldsLive = Layer.effect(
  Holds,
  Effect.gen(function* () {
    const db = yield* Database;
    const calendar = yield* CalendarProvider;
    const preferences = yield* Preferences;
    const now = Effect.map(
      Clock.currentTimeMillis,
      (millis) => new Date(millis)
    );

    const query = <A>(run: () => Promise<A>) => Effect.promise(run);

    const settle = (
      row: HoldRow,
      to: HoldStateTag,
      changes: Partial<Pick<HoldRow, "etag">> = {}
    ) =>
      Effect.gen(function* () {
        const from = decodeState(row.state);
        yield* Effect.orDie(moveHold(from, to));
        const updatedAt = yield* now;
        yield* query(() =>
          db
            .update(calendarHold)
            .set({ state: to, ...changes, updatedAt })
            .where(
              and(eq(calendarHold.id, row.id), eq(calendarHold.state, from))
            )
        );
      });

    const rowsFor = (draftId: string) =>
      query(() =>
        db
          .select()
          .from(calendarHold)
          .where(eq(calendarHold.draftId, draftId))
          .orderBy(asc(calendarHold.slotStart))
      );

    const target = (userId: string) =>
      Effect.gen(function* () {
        const accounts = yield* query(() => readGmailAccounts(db, userId));
        const account = accounts.find(({ scope }) =>
          hasCapability(scope, "calendar")
        );
        if (account === undefined) {
          return yield* unavailable("NoCalendar");
        }
        const [primary] = yield* query(() =>
          db
            .select({ googleId: calendarCalendar.googleId })
            .from(calendarCalendar)
            .where(
              and(
                eq(calendarCalendar.accountId, account.id),
                eq(calendarCalendar.primary, true)
              )
            )
            .limit(1)
        );
        const calendarId = primary?.googleId ?? account.email;
        return calendarId === null
          ? yield* unavailable("NoCalendar")
          : { accountId: account.id, calendarId };
      });

    const ownedDraft = (userId: string, draftId: string) =>
      query(() =>
        db
          .select({
            organizationId: mailDraft.organizationId,
            threadId: mailDraft.threadId,
            proposedSlots: mailDraft.proposedSlots,
            subject: mailThread.subject,
          })
          .from(mailDraft)
          .innerJoin(mailAccount, eq(mailAccount.id, mailDraft.accountId))
          .innerJoin(mailThread, eq(mailThread.id, mailDraft.threadId))
          .where(and(eq(mailDraft.id, draftId), eq(mailAccount.userId, userId)))
          .limit(1)
      ).pipe(
        Effect.flatMap(([draft]) =>
          draft === undefined
            ? Effect.fail(unavailable("NoDraft"))
            : Effect.succeed(draft)
        )
      );

    const release = (rows: readonly HoldRow[], to: "Released" | "Expired") =>
      Effect.forEach(
        rows,
        (row) =>
          calendar
            .deleteEvent(row.accountId, row.calendarId, {
              id: row.googleEventId,
              etag: row.etag ?? undefined,
            })
            .pipe(
              Effect.catchTag("EventChanged", () =>
                Effect.logInfo("hold changed in Google, left in place")
              ),
              Effect.zipRight(
                settle(row, row.state === "Requested" ? "Failed" : to)
              ),
              Effect.as(true),
              Effect.catchAll((error) =>
                Effect.logWarning("hold release failed").pipe(
                  Effect.annotateLogs({ holdId: row.id, reason: error._tag }),
                  Effect.as(false)
                )
              )
            ),
        { concurrency: 5 }
      ).pipe(Effect.map((released) => released.filter(Boolean).length));

    const forDraft: HoldsShape["forDraft"] = (userId, draftId) =>
      query(() =>
        db
          .select()
          .from(calendarHold)
          .where(
            and(
              eq(calendarHold.draftId, draftId),
              eq(calendarHold.userId, userId)
            )
          )
          .orderBy(asc(calendarHold.slotStart))
      ).pipe(
        Effect.map((rows) => rows.map(toHold)),
        Effect.withSpan("Holds.forDraft")
      );

    const placeSlots = (
      userId: string,
      draftId: string,
      draft: Effect.Effect.Success<ReturnType<typeof ownedDraft>>,
      slots: readonly ProposedSlot[],
      expiry: HoldExpiry
    ) =>
      Effect.gen(function* () {
        const { accountId, calendarId } = yield* target(userId);
        const { holds: visibility } = yield* preferences.get(
          userId,
          Option.none()
        );
        const at = yield* now;
        const expiresAt = new Date(
          at.getTime() + Duration.toMillis(EXPIRY[expiry])
        );

        const place = (slot: ProposedSlot) =>
          Effect.gen(function* () {
            const id = yield* makeId("hold");
            const sameSlot = and(
              eq(calendarHold.draftId, draftId),
              eq(calendarHold.slotStart, slot.start)
            );
            const [row] = yield* query(async () => {
              await db
                .delete(calendarHold)
                .where(and(sameSlot, inArray(calendarHold.state, FINISHED)));
              await db
                .insert(calendarHold)
                .values({
                  id,
                  organizationId: draft.organizationId,
                  userId,
                  accountId,
                  draftId,
                  threadId: draft.threadId,
                  calendarId,
                  slotStart: slot.start,
                  slotEnd: slot.end,
                  label: slot.label,
                  googleEventId: holdEventId(id),
                  state: "Requested",
                  expiresAt,
                  createdAt: at,
                  updatedAt: at,
                })
                .onConflictDoNothing();
              return db.select().from(calendarHold).where(sameSlot);
            });
            if (row === undefined || row.state !== "Requested") {
              return;
            }
            yield* calendar
              .insertEvent(row.accountId, row.calendarId, {
                id: row.googleEventId,
                holdId: row.id,
                summary: holdTitle(draft.subject),
                start: row.slotStart,
                end: row.slotEnd,
                transparency: visibility === "busy" ? "opaque" : "transparent",
              })
              .pipe(
                Effect.matchEffect({
                  onFailure: (error) =>
                    Effect.logWarning("hold insert failed").pipe(
                      Effect.annotateLogs({
                        holdId: row.id,
                        reason: error._tag,
                      }),
                      Effect.zipRight(settle(row, "Failed"))
                    ),
                  onSuccess: ({ etag }) => settle(row, "Held", { etag }),
                })
              );
          });

        const placed = yield* Effect.forEach(
          slots,
          (slot) => Effect.exit(place(slot)),
          { concurrency: "unbounded" }
        );
        yield* Effect.all(placed, { discard: true });
      });

    const slotRow = (draftId: string, slot: ProposedSlot) =>
      Effect.map(rowsFor(draftId), (rows) =>
        rows.find((row) => row.slotStart.getTime() === slot.start.getTime())
      );

    const isLive = (row: HoldRow) => LIVE.some((state) => state === row.state);

    const confirm: HoldsShape["confirm"] = (userId, draftId, slot, meeting) =>
      Effect.gen(function* () {
        const draft = yield* ownedDraft(userId, draftId);
        const existing = yield* slotRow(draftId, slot);
        if (existing?.state === "Confirmed") {
          return toHold(existing);
        }
        if (!(existing && isLive(existing))) {
          yield* placeSlots(userId, draftId, draft, [slot], "1d");
        }
        const row = yield* slotRow(draftId, slot);
        if (row?.state !== "Held" || row.etag === null) {
          return yield* unavailable("NoCalendar");
        }
        const event = { id: row.googleEventId, etag: row.etag };
        const etag = yield* calendar
          .patchEvent(row.accountId, row.calendarId, event, {
            ...meeting,
            transparency: "opaque",
            sendUpdates: "all",
          })
          .pipe(
            Effect.map((written) => written.etag),
            Effect.catchTag("EventChanged", () =>
              calendar
                .event(row.accountId, row.calendarId, event.id)
                .pipe(
                  Effect.flatMap((current) =>
                    Option.isSome(current) &&
                    (current.value.attendees ?? []).length > 0
                      ? Effect.succeed(current.value.etag ?? null)
                      : Effect.fail(unavailable("Changed"))
                  )
                )
            ),
            Effect.mapError((error) =>
              error._tag === "HoldsUnavailable"
                ? error
                : unavailable("NoCalendar")
            )
          );
        yield* settle(row, "Confirmed", { etag });
        const others = yield* rowsFor(draftId);
        yield* release(
          others.filter((other) => other.id !== row.id && isLive(other)),
          "Released"
        );
        return toHold({ ...row, state: "Confirmed", etag });
      }).pipe(
        Effect.withSpan("Holds.confirm"),
        Effect.annotateLogs({ draftId })
      );

    return Holds.of({
      confirm,
      hold: (userId, draftId, expiry) =>
        Effect.gen(function* () {
          const draft = yield* ownedDraft(userId, draftId);
          const slots = Option.match(decodeProposed(draft.proposedSlots), {
            onNone: () => [],
            onSome: ({ slots: offered }) => offered,
          });
          if (slots.length === 0) {
            return yield* unavailable("NoTimes");
          }
          yield* placeSlots(userId, draftId, draft, slots, expiry);
          return yield* forDraft(userId, draftId);
        }).pipe(
          Effect.withSpan("Holds.hold", { attributes: { expiry } }),
          Effect.annotateLogs({ draftId })
        ),
      forDraft,
      releaseDraft: (draftId) =>
        rowsFor(draftId).pipe(
          Effect.flatMap((rows) =>
            release(
              rows.filter((row) => LIVE.some((state) => state === row.state)),
              "Released"
            )
          ),
          Effect.asVoid,
          Effect.withSpan("Holds.releaseDraft"),
          Effect.annotateLogs({ draftId })
        ),
      expire: () =>
        Effect.gen(function* () {
          const at = yield* now;
          const due = yield* query(() =>
            db
              .select()
              .from(calendarHold)
              .where(
                and(
                  inArray(calendarHold.state, LIVE),
                  lte(calendarHold.expiresAt, at)
                )
              )
          );
          return yield* release(due, "Expired");
        }).pipe(Effect.withSpan("Holds.expire")),
      reconcile: (accountId) =>
        Effect.gen(function* () {
          const unseen = yield* query(() =>
            db
              .select()
              .from(calendarHold)
              .where(
                and(
                  eq(calendarHold.accountId, accountId),
                  eq(calendarHold.state, "Held"),
                  notExists(
                    db
                      .select({ id: calendarEvent.id })
                      .from(calendarEvent)
                      .where(
                        and(
                          eq(calendarEvent.accountId, calendarHold.accountId),
                          eq(calendarEvent.googleId, calendarHold.googleEventId)
                        )
                      )
                  )
                )
              )
          );
          yield* Effect.forEach(
            unseen,
            (row) =>
              calendar
                .event(row.accountId, row.calendarId, row.googleEventId)
                .pipe(
                  Effect.flatMap((event) =>
                    Option.isNone(event) || event.value.status === "cancelled"
                      ? settle(row, "Released")
                      : Effect.void
                  ),
                  Effect.catchAll((error) =>
                    Effect.logWarning("hold reconcile failed").pipe(
                      Effect.annotateLogs({
                        holdId: row.id,
                        reason: error._tag,
                      })
                    )
                  )
                ),
            { concurrency: 5 }
          );
        }).pipe(
          Effect.withSpan("Holds.reconcile"),
          Effect.annotateLogs({ accountId })
        ),
    });
  })
);
