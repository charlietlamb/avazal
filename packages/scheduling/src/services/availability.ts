import {
  type BusyRange,
  CalendarProvider,
} from "@avazal/calendar/calendar-provider";
import { Database } from "@avazal/db/client";
import { hasCapability } from "@avazal/schema/deliverability";
import type {
  Interval,
  SlotRequest,
  Suggestion,
} from "@avazal/schema/scheduling";
import { Clock, Context, Effect, Layer, Option } from "effect";
import { readLocalBusy, readOwnAccounts } from "../busy-repository";
import { splitAttendees } from "../domain/attendees";
import { type Busy, busyOf } from "../domain/busy";
import { findFreeSlots } from "../domain/find-free-slots";
import { rankSlots } from "../domain/rank-slots";
import { Preferences } from "../preferences";

const SUGGESTIONS = 3;

export interface AvailabilityShape {
  readonly suggest: (
    userId: string,
    request: SlotRequest
  ) => Effect.Effect<Suggestion>;
}

export class Availability extends Context.Tag(
  "@avazal/scheduling/Availability"
)<Availability, AvailabilityShape>() {}

const hard = (ranges: readonly BusyRange[]): Busy[] =>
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
    ) =>
      Option.isNone(accountId) || coworkers.length === 0
        ? Effect.succeed(new Map<string, readonly BusyRange[]>())
        : calendar
            .freeBusy(accountId.value, coworkers, {
              timeMin: new Date(window.start),
              timeMax: new Date(window.end),
            })
            .pipe(
              Effect.catchAll((error) =>
                Effect.logWarning("freeBusy failed, coworkers unknown").pipe(
                  Effect.annotateLogs({ reason: error._tag }),
                  Effect.as(new Map<string, readonly BusyRange[]>())
                )
              )
            );

    return Availability.of({
      suggest: (userId, request) =>
        Effect.gen(function* () {
          const [rules, accounts, local, now] = yield* Effect.all(
            [
              preferences.get(userId, Option.none()),
              Effect.promise(() => readOwnAccounts(db, userId)),
              Effect.promise(() => readLocalBusy(db, userId, request.window)),
              Clock.currentTimeMillis,
            ],
            { concurrency: "unbounded" }
          );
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
            ...coworkers.flatMap((address) => hard(checked.get(address) ?? [])),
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
              limit: SUGGESTIONS,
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
