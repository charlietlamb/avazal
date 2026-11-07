import type {
  CalendarProviderShape,
  EventChanges,
} from "@avazal/calendar/ports/calendar-provider";
import type { Database } from "@avazal/db/client";
import {
  type Hold,
  type HoldExpiry,
  HoldsUnavailable,
} from "@avazal/schema/calendar/holds";
import { makeId } from "@avazal/schema/ids/make-id";
import type { ProposedSlot } from "@avazal/schema/mail/ai";
import { DateTime, Duration, Effect, Option } from "effect";
import { holdEventId, holdTitle } from "../domain/hold";
import type { PreferencesShape } from "../preferences";
import type { CalendarAccountOf } from "../repositories/calendar-accounts";
import {
  type HoldRow,
  type HoldRowsShape,
  readPrimaryCalendarId,
} from "../repositories/holds";
import type { OwnedDraft, OwnedDrafts } from "../repositories/owned-drafts";
import { isLiveRow, type makeHoldRelease } from "./hold-release";

const EXPIRY: Readonly<Record<HoldExpiry, Duration.DurationInput>> = {
  "1d": "1 day",
  "3d": "3 days",
  "1w": "7 days",
};

export const toHold = (row: HoldRow): Hold => ({
  id: row.id,
  start: row.slotStart,
  end: row.slotEnd,
  label: row.label,
  state: row.state,
  expiresAt: row.expiresAt,
});

export const unavailable = (reason: HoldsUnavailable["reason"]) =>
  new HoldsUnavailable({ reason });

export const ownedDraft = (
  drafts: OwnedDrafts,
  userId: string,
  draftId: string
) =>
  drafts(userId, draftId).pipe(Effect.orElseFail(() => unavailable("NoDraft")));

interface HoldPlacementDeps {
  readonly accountsOf: CalendarAccountOf;
  readonly calendar: CalendarProviderShape;
  readonly db: typeof Database.Service;
  readonly drafts: OwnedDrafts;
  readonly holds: HoldRowsShape;
  readonly preferences: PreferencesShape;
  readonly release: ReturnType<typeof makeHoldRelease>["release"];
  readonly settle: ReturnType<typeof makeHoldRelease>["settle"];
}

export const makeHoldPlacement = ({
  accountsOf,
  calendar,
  db,
  drafts,
  holds,
  preferences,
  release,
  settle,
}: HoldPlacementDeps) => {
  const draftRows = (draftId: string) => holds.draft(draftId);

  const holdCalendar = (userId: string) =>
    Effect.gen(function* () {
      const { calendar: found } = yield* accountsOf(userId);
      if (Option.isNone(found)) {
        return yield* unavailable("NoCalendar");
      }
      const account = found.value;
      const googleCalendarId =
        (yield* Effect.promise(() => readPrimaryCalendarId(db, account.id))) ??
        account.email;
      return googleCalendarId === null
        ? yield* unavailable("NoCalendar")
        : { accountId: account.id, googleCalendarId };
    });

  const placeSlots = (
    userId: string,
    draftId: string,
    draft: OwnedDraft,
    slots: readonly ProposedSlot[],
    expiry: HoldExpiry
  ) =>
    Effect.gen(function* () {
      const { accountId, googleCalendarId } = yield* holdCalendar(userId);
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
          const row = yield* holds.request({
            id,
            organizationId: draft.organizationId,
            userId,
            accountId,
            draftId,
            googleCalendarId,
            slotStart: slot.start,
            slotEnd: slot.end,
            label: slot.label,
            googleEventId: holdEventId(id),
            state: "Requested",
            expiresAt,
            createdAt: at,
            updatedAt: at,
          });
          if (row === undefined || row.state !== "Requested") {
            return;
          }
          yield* calendar
            .insertEvent(row.accountId, row.googleCalendarId, {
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

      /* Every slot gets its attempt before the first defect is raised. */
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

  const confirm = (
    userId: string,
    draftId: string,
    slot: ProposedSlot,
    meeting: EventChanges
  ): Effect.Effect<Hold, HoldsUnavailable> =>
    Effect.gen(function* () {
      const draft = yield* ownedDraft(drafts, userId, draftId);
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
        .patchEvent(row.accountId, row.googleCalendarId, event, {
          ...meeting,
          transparency: "opaque",
          sendUpdates: "all",
        })
        .pipe(
          Effect.map((written) => written.etag),
          /* A retry after Google took the invite but we lost the reply. */
          Effect.catchTag("EventChanged", () =>
            calendar
              .event(row.accountId, row.googleCalendarId, event.id)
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
      const confirmed = yield* settle(row, "Confirmed", { etag });
      if (!confirmed) {
        const stored = yield* slotRow(draftId, slot);
        return stored?.state === "Confirmed"
          ? toHold(stored)
          : yield* unavailable("Changed");
      }
      const others = yield* draftRows(draftId);
      yield* release(
        others.filter((other) => other.id !== row.id && isLiveRow(other)),
        "Released"
      );
      return toHold({ ...row, state: "Confirmed", etag });
    }).pipe(Effect.withSpan("Holds.confirm"), Effect.annotateLogs({ draftId }));

  return { confirm, placeSlots };
};
