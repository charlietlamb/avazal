import {
  Clock,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  Schedule,
} from "effect";
import { AuthRevoked, Transient } from "../domain/errors";
import {
  type SyncFleet,
  type SyncPage,
  type SyncResource,
  SyncSignal,
  SyncState,
  type SyncTrigger,
  TOKEN_REFRESH_FAILED,
} from "../domain/sync-resource";

const RENEW_AHEAD = Duration.days(1);
const BACKFILL_STALL = Duration.minutes(15);

const retryFetch = Schedule.exponential(Duration.millis(200)).pipe(
  Schedule.jittered,
  Schedule.intersect(Schedule.recurs(2))
);

// Token refresh failures are counted by the token policy, so retrying them
// here would trip reauth three times faster.
const isRetryable = (error: unknown) =>
  error instanceof Transient && error.reason !== TOKEN_REFRESH_FAILED;

interface Tagged {
  readonly _tag: string;
}

type WithoutRevoked<E> = Exclude<E, Extract<E, AuthRevoked>>;

export const withSyncSignals =
  (
    signal: (signal: SyncSignal) => Effect.Effect<void>,
    { failOnTransient } = { failOnTransient: true }
  ) =>
  <A, E extends Tagged, R>(effect: Effect.Effect<A, E, R>) =>
    effect.pipe(
      Effect.tap(() => signal(SyncSignal.Succeeded())),
      Effect.tapError((error) =>
        failOnTransient && error instanceof Transient
          ? signal(SyncSignal.Failed({ reason: error.reason }))
          : Effect.void
      ),
      Effect.catchIf(
        (error): error is Extract<E, AuthRevoked> =>
          error instanceof AuthRevoked,
        () => signal(SyncSignal.Revoked())
      )
    );

const transition = (resource: string, from: string, to: string) =>
  Effect.logInfo("sync state changed").pipe(
    Effect.annotateLogs({ resource, from, to })
  );

const drain = <Cursor, Change, E extends Tagged>(
  apply: SyncResource<Cursor, Change, E>["apply"],
  fetch: (
    pageToken: Option.Option<string>
  ) => Effect.Effect<SyncPage<Cursor, Change>, E>,
  reset: boolean
) => {
  const step = (
    pageToken: Option.Option<string>,
    first: boolean
  ): Effect.Effect<number, E> =>
    fetch(pageToken).pipe(
      Effect.retry({ schedule: retryFetch, while: isRetryable }),
      Effect.tap((page) =>
        apply({
          changes: page.changes,
          cursor: Option.isNone(page.next) ? page.cursor : Option.none(),
          reset: reset && first,
        })
      ),
      Effect.flatMap((page) =>
        Option.match(page.next, {
          onNone: () => Effect.succeed(page.size),
          onSome: (next) =>
            Effect.map(
              step(Option.some(next), false),
              (size) => size + page.size
            ),
        })
      )
    );
  return step(Option.none(), true);
};

const fullSync = <Cursor, Change, E extends Tagged, Expired extends Tagged>(
  resource: SyncResource<Cursor, Change, E, Expired>,
  from: string
) =>
  drain(resource.apply, resource.full, true).pipe(
    Effect.tap(() => transition(resource.resource, from, "Live"))
  );

const syncResource = <Cursor, Change, E extends Tagged, Expired extends Tagged>(
  resource: SyncResource<Cursor, Change, E, Expired>,
  trigger: SyncTrigger
) =>
  Effect.gen(function* () {
    const state = yield* resource.state;
    if (Option.isNone(state)) {
      return;
    }
    const synced = yield* SyncState.$match(state.value, {
      NeverSynced: () => fullSync(resource, "NeverSynced"),
      CursorExpired: () => fullSync(resource, "CursorExpired"),
      TokenFailing: ({ cursor }) =>
        Option.match(cursor, {
          onNone: () => fullSync(resource, "TokenFailing"),
          onSome: (live) => incremental(resource, live),
        }),
      Backfilling: ({ cursor }) =>
        Option.match(cursor, {
          onNone: () => Effect.succeed(0),
          onSome: (live) => incremental(resource, live),
        }),
      Live: ({ cursor }) => incremental(resource, cursor),
    });
    if (trigger === "sweep" && synced > 0) {
      yield* Effect.logWarning("sweep found changes push missed").pipe(
        Effect.annotateLogs({ changes: synced })
      );
    }
  });

const incremental = <Cursor, Change, E extends Tagged, Expired extends Tagged>(
  resource: SyncResource<Cursor, Change, E, Expired>,
  cursor: Cursor
) =>
  drain<Cursor, Change, E | Expired>(
    resource.apply,
    (pageToken) => resource.incremental(cursor, pageToken),
    false
  ).pipe(
    Effect.catchIf(resource.isCursorExpired, () =>
      transition(resource.resource, "Live", "CursorExpired").pipe(
        Effect.zipRight(fullSync(resource, "CursorExpired"))
      )
    )
  );

const nowPlus = (offsetMillis: number) =>
  Effect.map(Clock.currentTimeMillis, (now) => new Date(now + offsetMillis));

export interface SyncRunnerShape {
  readonly renewDue: <Key, E>(
    fleet: SyncFleet<Key, E>
  ) => Effect.Effect<number, E>;
  readonly sweepStale: <Key, E>(
    fleet: SyncFleet<Key, E>
  ) => Effect.Effect<number, E>;
  readonly syncNow: <Cursor, Change, E extends Tagged, Expired extends Tagged>(
    resource: SyncResource<Cursor, Change, E, Expired>,
    trigger: SyncTrigger
  ) => Effect.Effect<void, WithoutRevoked<E>>;
}

export class SyncRunner extends Context.Tag("@avazal/google-sync/SyncRunner")<
  SyncRunner,
  SyncRunnerShape
>() {}

export const SyncRunnerLive = Layer.succeed(
  SyncRunner,
  SyncRunner.of({
    syncNow: (resource, trigger) =>
      syncResource(resource, trigger).pipe(
        withSyncSignals(resource.signal),
        Effect.asVoid,
        Effect.withSpan("SyncRunner.syncNow", {
          attributes: { resource: resource.resource, trigger },
        }),
        Effect.annotateLogs({ resource: resource.resource })
      ),
    renewDue: (fleet) =>
      Effect.gen(function* () {
        const due = yield* fleet.watchesDueBefore(
          yield* nowPlus(Duration.toMillis(RENEW_AHEAD))
        );
        yield* Effect.forEach(due, fleet.renew, { discard: true });
        yield* Effect.logInfo("watch renewals enqueued").pipe(
          Effect.annotateLogs({ count: due.length })
        );
        return due.length;
      }).pipe(
        Effect.withSpan("SyncRunner.renewDue", {
          attributes: { resource: fleet.resource },
        }),
        Effect.annotateLogs({ resource: fleet.resource })
      ),
    sweepStale: (fleet) =>
      Effect.gen(function* () {
        const syncable = yield* fleet.syncable();
        const stalled = yield* fleet.stalledBackfills(
          yield* nowPlus(-Duration.toMillis(BACKFILL_STALL))
        );
        yield* Effect.forEach(syncable, fleet.sync, { discard: true });
        yield* Effect.forEach(stalled, fleet.backfill, { discard: true });
        yield* Effect.logInfo("stale syncs enqueued").pipe(
          Effect.annotateLogs({
            syncs: syncable.length,
            backfills: stalled.length,
          })
        );
        return syncable.length + stalled.length;
      }).pipe(
        Effect.withSpan("SyncRunner.sweepStale", {
          attributes: { resource: fleet.resource },
        }),
        Effect.annotateLogs({ resource: fleet.resource })
      ),
  })
);
