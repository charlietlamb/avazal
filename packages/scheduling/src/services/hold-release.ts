import {
  CalendarProvider,
  type CalendarProviderShape,
} from "@avazal/calendar/ports/calendar-provider";
import { Database } from "@avazal/db/client";
import type { MailboxRelease } from "@avazal/mail/services/mailboxes/disconnect-mailbox";
import { type HoldStateTag, isLiveHold } from "@avazal/schema/calendar/holds";
import type { MailAccountId } from "@avazal/schema/mail/events";
import { DateTime, Effect } from "effect";
import { moveHold, releasedState } from "../domain/hold";
import {
  type HoldRow,
  type HoldWrite,
  holdRows,
  writeHoldState,
} from "../repositories/holds";

/* Resolves false when the row left `row.state` before this write landed. */
export type WriteHoldState = (
  row: HoldRow,
  changes: HoldWrite
) => Effect.Effect<boolean>;

export type ReleaseHolds = (
  rows: readonly HoldRow[],
  to: "Released" | "Expired"
) => Effect.Effect<number>;

export const isLiveRow = (row: HoldRow) => isLiveHold(row.state);

export const makeHoldRelease = (
  calendar: Pick<CalendarProviderShape, "deleteEvent">,
  write: WriteHoldState
) => {
  const settle = (
    row: HoldRow,
    to: HoldStateTag,
    changes: Partial<Pick<HoldRow, "etag">> = {}
  ) =>
    Effect.gen(function* () {
      const state = yield* Effect.orDie(moveHold(row.state, to));
      const updatedAt = yield* DateTime.nowAsDate;
      const applied = yield* write(row, { state, ...changes, updatedAt });
      if (!applied) {
        yield* Effect.logWarning("hold state changed concurrently").pipe(
          Effect.annotateLogs({ holdId: row.id, from: row.state, to: state })
        );
      }
      return applied;
    });

  const release: ReleaseHolds = (rows, to) =>
    Effect.forEach(
      rows,
      (row) =>
        calendar
          .deleteEvent(row.accountId, row.googleCalendarId, {
            id: row.googleEventId,
            etag: row.etag ?? undefined,
          })
          .pipe(
            Effect.catchTag("EventChanged", () =>
              Effect.logInfo("hold changed in Google, left in place")
            ),
            Effect.zipRight(settle(row, releasedState(row.state, to))),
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

  return { settle, release };
};

export const releaseAccountHolds =
  (
    rowsFor: (accountId: string) => Effect.Effect<readonly HoldRow[]>,
    release: ReleaseHolds
  ) =>
  (accountId: string) =>
    rowsFor(accountId).pipe(
      Effect.flatMap((rows) => release(rows.filter(isLiveRow), "Released")),
      Effect.asVoid,
      Effect.withSpan("Holds.releaseAccount"),
      Effect.annotateLogs({ accountId })
    );

export const writeHoldStateTo =
  (db: typeof Database.Service): WriteHoldState =>
  (row, changes) =>
    Effect.promise(() => writeHoldState(db, row, changes));

export const accountHoldsRelease = Effect.gen(function* () {
  const db = yield* Database;
  const calendar = yield* CalendarProvider;
  const holds = yield* holdRows;
  const { release } = makeHoldRelease(calendar, writeHoldStateTo(db));
  const releaseAccount = releaseAccountHolds(holds.account, release);
  const step: MailboxRelease = {
    name: "calendar-holds",
    release: (accountId: MailAccountId) => releaseAccount(accountId),
  };
  return step;
});
