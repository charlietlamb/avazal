import { Data, Duration, type Effect, type Option } from "effect";

export type SyncState<Cursor> = Data.TaggedEnum<{
  NeverSynced: Record<never, never>;
  Backfilling: { readonly cursor: Option.Option<Cursor> };
  Live: { readonly cursor: Cursor };
  CursorExpired: Record<never, never>;
  TokenFailing: {
    readonly cursor: Option.Option<Cursor>;
    readonly failures: number;
    readonly since: Date;
  };
}>;

interface SyncStateDefinition extends Data.TaggedEnum.WithGenerics<1> {
  readonly taggedEnum: SyncState<this["A"]>;
}

export const SyncState = Data.taggedEnum<SyncStateDefinition>();

export type SyncSignal = Data.TaggedEnum<{
  Revoked: Record<never, never>;
  Failed: { readonly reason: string };
  Succeeded: Record<never, never>;
}>;

export const SyncSignal = Data.taggedEnum<SyncSignal>();

export type SyncTrigger = "push" | "sweep";

export interface SyncPage<Cursor, Change> {
  readonly changes: Change;
  readonly cursor: Option.Option<Cursor>;
  readonly next: Option.Option<string>;
  readonly size: number;
}

export interface SyncBatch<Cursor, Change> {
  readonly changes: Change;
  readonly cursor: Option.Option<Cursor>;
  readonly reset: boolean;
}

export interface SyncResource<
  Cursor,
  Change,
  E extends { readonly _tag: string },
  Expired extends { readonly _tag: string } = never,
> {
  readonly apply: (batch: SyncBatch<Cursor, Change>) => Effect.Effect<void, E>;
  readonly full: (
    pageToken: Option.Option<string>
  ) => Effect.Effect<SyncPage<Cursor, Change>, E>;
  readonly incremental: (
    cursor: Cursor,
    pageToken: Option.Option<string>
  ) => Effect.Effect<SyncPage<Cursor, Change>, E | Expired>;
  readonly isCursorExpired: (error: E | Expired) => error is Expired;
  readonly resource: string;
  readonly signal: (signal: SyncSignal) => Effect.Effect<void>;
  readonly state: Effect.Effect<Option.Option<SyncState<Cursor>>, E>;
  readonly stopWatch: Effect.Effect<void, E>;
  readonly watch: Effect.Effect<void, E>;
}

export interface SyncFleet<Key, E> {
  readonly backfill: (key: Key) => Effect.Effect<void, E>;
  readonly renew: (key: Key) => Effect.Effect<void, E>;
  readonly resource: string;
  readonly stalledBackfills: (
    idleSince: Date
  ) => Effect.Effect<readonly Key[], E>;
  readonly sync: (key: Key) => Effect.Effect<void, E>;
  readonly syncable: () => Effect.Effect<readonly Key[], E>;
  readonly watchesDueBefore: (before: Date) => Effect.Effect<readonly Key[], E>;
}

export const TOKEN_REFRESH_FAILED = "token refresh failed";

const REAUTH_AFTER_FAILURES = 3;
const REAUTH_AFTER = Duration.minutes(15);

export interface TokenStreak {
  readonly failures: number;
  readonly since: Date;
}

export const tokenVerdict = (
  streak: TokenStreak,
  now: Date
): "Revoked" | "Failing" =>
  streak.failures >= REAUTH_AFTER_FAILURES &&
  now.getTime() - streak.since.getTime() >= Duration.toMillis(REAUTH_AFTER)
    ? "Revoked"
    : "Failing";
