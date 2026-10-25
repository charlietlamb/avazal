import {
  CalendarProvider,
  type EventChanges,
} from "@avazal/calendar/calendar-provider";
import { mailScope } from "@avazal/crypto/scope";
import {
  type ScopedKeyring,
  scopedKeyring,
} from "@avazal/crypto/scoped-keyring";
import { Database } from "@avazal/db/client";
import { makeId } from "@avazal/ids";
import { threadCells, threadRowId } from "@avazal/mail/sealed-rows";
import {
  type Hold,
  type HoldExpiry,
  HoldStateTag,
  HoldsUnavailable,
  isLiveHold,
} from "@avazal/schema/holds";
import type { ProposedSlot } from "@avazal/schema/mail-ai";
import { ProposedSlots } from "@avazal/schema/meeting";
import {
  Context,
  DateTime,
  Duration,
  Effect,
  Layer,
  Option,
  Schema,
} from "effect";
import {
  holdEventId,
  holdTitle,
  moveHold,
  releasedState,
} from "../domain/hold";
import { Preferences } from "../preferences";
import {
  calendarAccount,
  readGmailAccounts,
} from "../repositories/calendar-busy";
import {
  type HoldRow,
  type OwnedDraft,
  readDraftHolds,
  readDueHolds,
  readOwnedDraft,
  readPrimaryCalendarId,
  readUnseenHolds,
  requestHold,
  writeHoldState,
} from "../repositories/holds";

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

const EXPIRY: Readonly<Record<HoldExpiry, Duration.DurationInput>> = {
  "1d": "1 day",
  "3d": "3 days",
  "1w": "7 days",
};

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

const isLiveRow = (row: HoldRow) => isLiveHold(row.state);

const unavailable = (reason: HoldsUnavailable["reason"]) =>
  new HoldsUnavailable({ reason });

export const ownedDraft = (
  db: typeof Database.Service,
  keyring: ScopedKeyring,
  userId: string,
  draftId: string
) =>
  Effect.promise(() => readOwnedDraft(db, userId, draftId)).pipe(
    Effect.flatMap(Effect.fromNullable),
    Effect.orElseFail(() => unavailable("NoDraft")),
    Effect.flatMap((draft) =>
      Effect.map(
        keyring.one(draft.accountId),
        (keys): OwnedDraft => ({
          ...draft,
          ...threadCells.openSome(keys, threadRowId(draft), {
            subject: draft.subject,
          }),
        })
      )
    )
  );

export const HoldsLive = Layer.effect(
  Holds,
  Effect.gen(function* () {
    const db = yield* Database;
    const keyring = yield* scopedKeyring(mailScope);
    const calendar = yield* CalendarProvider;
    const preferences = yield* Preferences;

    const settle = (
      row: HoldRow,
      to: HoldStateTag,
      changes: Partial<Pick<HoldRow, "etag">> = {}
    ) =>
      Effect.gen(function* () {
        const state = yield* Effect.orDie(moveHold(decodeState(row.state), to));
        const updatedAt = yield* DateTime.nowAsDate;
        yield* Effect.promise(() =>
          writeHoldState(db, row, { state, ...changes, updatedAt })
        );
      });

    const holdCalendar = (userId: string) =>
      Effect.gen(function* () {
        const account = calendarAccount(
          yield* Effect.promise(() => readGmailAccounts(db, userId))
        );
        if (account === undefined) {
          return yield* unavailable("NoCalendar");
        }
        const calendarId =
          (yield* Effect.promise(() =>
            readPrimaryCalendarId(db, account.id)
          )) ?? account.email;
        return calendarId === null
          ? yield* unavailable("NoCalendar")
          : { accountId: account.id, calendarId };
      });

    const draftRows = (draftId: string) =>
      Effect.promise(() => readDraftHolds(db, draftId));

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
                settle(row, releasedState(decodeState(row.state), to))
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
      Effect.promise(() => readDraftHolds(db, draftId, userId)).pipe(
        Effect.map((rows) => rows.map(toHold)),
        Effect.withSpan("Holds.forDraft")
      );

    const placeSlots = (
      userId: string,
      draftId: string,
      draft: OwnedDraft,
      slots: readonly ProposedSlot[],
      expiry: HoldExpiry
    ) =>
      Effect.gen(function* () {
        const { accountId, calendarId } = yield* holdCalendar(userId);
        const { holds: visibility } = yield* preferences.get(
          userId,
          Option.none()
        );
        const at = yield* DateTime.nowAsDate;
        const expiresAt = new Date(
          at.getTime() + Duration.toMillis(EXPIRY[expiry])
        );

        const place = (slot: ProposedSlot) =>
          Effect.gen(function* () {
            const id = yield* makeId("hold");
            const row = yield* Effect.promise(() =>
              requestHold(db, {
                id,
                organizationId: draft.organizationId,
                userId,
                accountId,
                draftId,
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
            );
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

        // Every slot gets its attempt before the first defect is raised.
        const placed = yield* Effect.forEach(
          slots,
          (slot) => Effect.exit(place(slot)),
          { concurrency: "unbounded" }
        );
        yield* Effect.all(placed, { discard: true });
      });

    const slotRow = (draftId: string, slot: ProposedSlot) =>
      Effect.map(draftRows(draftId), (rows) =>
        rows.find((row) => row.slotStart.getTime() === slot.start.getTime())
      );

    const confirm: HoldsShape["confirm"] = (userId, draftId, slot, meeting) =>
      Effect.gen(function* () {
        const draft = yield* ownedDraft(db, keyring, userId, draftId);
        const existing = yield* slotRow(draftId, slot);
        if (existing?.state === "Confirmed") {
          return toHold(existing);
        }
        if (existing === undefined || !isLiveRow(existing)) {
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
            // A retry after Google took the invite but we lost the reply.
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
        const others = yield* draftRows(draftId);
        yield* release(
          others.filter((other) => other.id !== row.id && isLiveRow(other)),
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
          const draft = yield* ownedDraft(db, keyring, userId, draftId);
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
        draftRows(draftId).pipe(
          Effect.flatMap((rows) => release(rows.filter(isLiveRow), "Released")),
          Effect.asVoid,
          Effect.withSpan("Holds.releaseDraft"),
          Effect.annotateLogs({ draftId })
        ),
      expire: () =>
        DateTime.nowAsDate.pipe(
          Effect.flatMap((at) => Effect.promise(() => readDueHolds(db, at))),
          Effect.flatMap((due) => release(due, "Expired")),
          Effect.withSpan("Holds.expire")
        ),
      reconcile: (accountId) =>
        Effect.gen(function* () {
          const unseen = yield* Effect.promise(() =>
            readUnseenHolds(db, accountId)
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
