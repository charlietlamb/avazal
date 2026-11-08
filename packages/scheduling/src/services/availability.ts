import {
  type BusyRange,
  CalendarProvider,
} from "@avazal/calendar/ports/calendar-provider";
import type {
  HoldVisibility,
  Interval,
  SlotRequest,
  Suggestion,
} from "@avazal/schema/calendar/scheduling";
import type { MailAccountId } from "@avazal/schema/mail/events";
import { Clock, Context, Effect, Layer, Option } from "effect";
import { splitAttendees } from "../domain/attendees";
import { type Busy, busyOf } from "../domain/busy";
import { findFreeSlots } from "../domain/find-free-slots";
import { rankSlots } from "../domain/rank-slots";
import { Preferences } from "../preferences";
import { calendarAccountOf } from "../repositories/calendar-accounts";
import { calendarBusy } from "../repositories/calendar-busy";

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
    const accountsOf = yield* calendarAccountOf;
    const preferences = yield* Preferences;
    const calendar = yield* CalendarProvider;
    const busyFor = yield* calendarBusy;

    const coworkerBusy = (
      accountId: Option.Option<MailAccountId>,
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
          const [stored, { accounts, calendar: calendarAccount }, local, now] =
            yield* Effect.all(
              [
                preferences.get(userId, Option.none()),
                accountsOf(userId),
                busyFor(userId, request.window),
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
            Option.map(calendarAccount, ({ id }) => id),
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
