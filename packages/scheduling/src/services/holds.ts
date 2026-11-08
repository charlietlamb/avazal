import {
  CalendarProvider,
  type EventChanges,
} from "@avazal/calendar/ports/calendar-provider";
import { Database } from "@avazal/db/client";
import type {
  Hold,
  HoldExpiry,
  HoldsUnavailable,
} from "@avazal/schema/calendar/holds";
import type { ProposedSlot } from "@avazal/schema/mail/ai";
import { Context, DateTime, Effect, Layer, Option } from "effect";
import { Preferences } from "../preferences";
import { calendarAccountOf } from "../repositories/calendar-accounts";
import { holdRows } from "../repositories/holds";
import { ownedDrafts } from "../repositories/owned-drafts";
import {
  makeHoldPlacement,
  ownedDraft,
  toHold,
  unavailable,
} from "./hold-placement";
import { isLiveRow, makeHoldRelease, writeHoldStateTo } from "./hold-release";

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

export const HoldsLive = Layer.effect(
  Holds,
  Effect.gen(function* () {
    const db = yield* Database;
    const drafts = yield* ownedDrafts;
    const accountsOf = yield* calendarAccountOf;
    const holds = yield* holdRows;
    const calendar = yield* CalendarProvider;
    const preferences = yield* Preferences;

    const { settle, release } = makeHoldRelease(calendar, writeHoldStateTo(db));

    const draftRows = (draftId: string) => holds.draft(draftId);

    const forDraft: HoldsShape["forDraft"] = (userId, draftId) =>
      holds.draft(draftId, userId).pipe(
        Effect.map((rows) => rows.map(toHold)),
        Effect.withSpan("Holds.forDraft")
      );

    const { confirm, placeSlots } = makeHoldPlacement({
      accountsOf,
      calendar,
      db,
      drafts,
      holds,
      preferences,
      release,
      settle,
    });

    return Holds.of({
      confirm,
      hold: (userId, draftId, expiry) =>
        Effect.gen(function* () {
          const draft = yield* ownedDraft(drafts, userId, draftId);
          const slots = draft.proposedSlots?.slots ?? [];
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
          Effect.flatMap((at) => holds.due(at)),
          Effect.flatMap((due) => release(due, "Expired")),
          Effect.withSpan("Holds.expire")
        ),
      reconcile: (accountId) =>
        Effect.gen(function* () {
          const unseen = yield* holds.unseen(accountId);
          yield* Effect.forEach(
            unseen,
            (row) =>
              calendar
                .event(row.accountId, row.googleCalendarId, row.googleEventId)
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
