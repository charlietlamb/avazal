import {
  type BusyRange,
  CalendarProvider,
} from "@avazal/calendar/calendar-provider";
import { Database } from "@avazal/db/client";
import { hasCapability } from "@avazal/schema/deliverability";
import type {
  HoldVisibility,
  Interval,
  SlotRequest,
  Suggestion,
} from "@avazal/schema/scheduling";
import { Clock, Context, Effect, Layer, Option } from "effect";
import { splitAttendees } from "../domain/attendees";
import { type Busy, busyOf } from "../domain/busy";
import { findFreeSlots } from "../domain/find-free-slots";
import { rankSlots } from "../domain/rank-slots";
import { Preferences } from "../preferences";
import {
  readCalendarBusy,
  readGmailAccounts,
} from "../repositories/calendar-busy";

const SUGGESTION_LIMIT = 3;

export interface AvailabilityShape {
  readonly suggest: (
    userId: string,
    request: SlotRequest,
    options?: { readonly holds?: HoldVisibility }
  ) => Effect.Effect<Suggestion>;
}

export class Availability extends Context.Tag(
  "@avazal/scheduling/Availability"
)<Availability, AvailabilityShape>() {}

type BusyByCalendar = ReadonlyMap<string, readonly BusyRange[]>;

const NOBODY_CHECKED: BusyByCalendar = new Map();

const hardBusy = (ranges: readonly BusyRange[]): Busy[] =>
  ranges.map(({ start, end }) => ({
    interval: { start: start.getTime(), end: end.getTime() },
    weight: "hard",
  }));

export const AvailabilityLive = Layer.effect(
  Availability,
  Effect.gen(function* () {
    const db = yield* Database;
    const preferences = yield* Preferences;
    const calendar = yield* CalendarProvider;

    const coworkerBusy = (
      accountId: Option.Option<string>,
      coworkers: readonly string[],
      window: Interval
    ): Effect.Effect<BusyByCalendar> =>
      Option.isNone(accountId) || coworkers.length === 0
        ? Effect.succeed(NOBODY_CHECKED)
        : calendar
            .freeBusy(accountId.value, coworkers, {
              timeMin: new Date(window.start),
              timeMax: new Date(window.end),
            })
            .pipe(
              Effect.tapError((error) =>
                Effect.logWarning("freeBusy failed, coworkers unknown").pipe(
                  Effect.annotateLogs({ reason: error._tag })
                )
              ),
              Effect.orElseSucceed(() => NOBODY_CHECKED)
            );

    return Availability.of({
      suggest: (userId, request, options) =>
        Effect.gen(function* () {
          const [stored, accounts, local, now] = yield* Effect.all(
            [
              preferences.get(userId, Option.none()),
              Effect.promise(() => readGmailAccounts(db, userId)),
              Effect.promise(() =>
                readCalendarBusy(db, userId, request.window)
              ),
              Clock.currentTimeMillis,
            ],
            { concurrency: "unbounded" }
          );
          const rules = { ...stored, holds: options?.holds ?? stored.holds };
          const { coworkers, external } = splitAttendees(
            request.attendees,
            accounts.flatMap(({ email }) => (email ? [email] : []))
          );
          const checked = yield* coworkerBusy(
            Option.fromNullable(
              accounts.find(({ scope }) => hasCapability(scope, "calendar"))?.id
            ),
            coworkers,
            request.window
          );
          const busy = [
            ...local.flatMap((source) => busyOf(source) ?? []),
            ...coworkers.flatMap((address) =>
              hardBusy(checked.get(address) ?? [])
            ),
          ];
          const { slots, rejected } = findFreeSlots({
            busy,
            now,
            request,
            rules,
          });
          return {
            slots: rankSlots({
              busy,
              limit: SUGGESTION_LIMIT,
              rules,
              slots,
              theirTimeZone: request.theirTimeZone,
            }),
            rejected,
            unknownAttendees: [
              ...external,
              ...coworkers.filter((address) => !checked.has(address)),
            ],
          };
        }).pipe(
          Effect.withSpan("Availability.suggest", {
            attributes: { attendees: request.attendees.length },
          }),
          Effect.annotateLogs({ userId })
        ),
    });
  })
);
