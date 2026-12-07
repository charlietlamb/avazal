import {
  Cache,
  type Cause,
  Clock,
  Context,
  Duration,
  Effect,
  Exit,
  Layer,
  Option,
  Schedule,
} from "effect";
import { KeyDestroyed, type KeyUnavailable, OpenError } from "../errors";
import { summarizeCause } from "../log-redaction";
import { type KeyScope, parseKeyScope } from "../scopes/scope";
import { makeScopeCache } from "../scopes/scope-cache";
import type { ScopeKeys } from "../scopes/scope-keys";
import { makeScopeLoader } from "../scopes/scope-loader";
import { makeSealAccounting } from "../sealing/seal-accounting";
import { DataKeyId } from "./data-keys/data-key-id";
import { type DataKeyRow, DataKeyStore } from "./data-keys/data-key-store";
import type { KeyMaterial } from "./key-material";

export const KEY_TTL = Duration.minutes(15);
export const FLUSH_SEALS_AT = 2 ** 12;
const SWEEP_EVERY = Duration.minutes(1);
const KEY_SCOPE_CAPACITY = 100_000;

type KeyError = KeyDestroyed | KeyUnavailable;

export interface RetiredKey {
  readonly id: DataKeyId;
  readonly retiredAt: Date;
  readonly scope: KeyScope;
}

export interface KeyringShape {
  readonly create: (scope: KeyScope) => Effect.Effect<ScopeKeys, KeyError>;
  readonly destroy: (scope: KeyScope) => Effect.Effect<readonly DataKeyId[]>;
  readonly destroyKey: (id: DataKeyId) => Effect.Effect<void>;
  readonly forScope: (scope: KeyScope) => Effect.Effect<ScopeKeys, KeyError>;
  readonly keyById: (
    id: DataKeyId
  ) => Effect.Effect<KeyMaterial, KeyError | OpenError>;
  readonly retiredBy: (at: Date) => Effect.Effect<readonly RetiredKey[]>;
  readonly retiredKey: (
    id: DataKeyId
  ) => Effect.Effect<Option.Option<RetiredKey>>;
  readonly rotate: (scope: KeyScope) => Effect.Effect<ScopeKeys, KeyError>;
}

export class Keyring extends Context.Tag("@avazal/crypto/Keyring")<
  Keyring,
  KeyringShape
>() {}

const retiredKeyOf = (row: DataKeyRow): RetiredKey[] =>
  row.retiredAt === null
    ? []
    : [
        {
          id: DataKeyId.make(row.id),
          scope: parseKeyScope(row.scope),
          retiredAt: row.retiredAt,
        },
      ];

export const KeyringLive = Layer.scoped(
  Keyring,
  Effect.gen(function* () {
    const store = yield* DataKeyStore;
    const keyScopes = yield* Cache.make({
      capacity: KEY_SCOPE_CAPACITY,
      timeToLive: Duration.infinity,
      lookup: (id: DataKeyId) =>
        Effect.map(
          store.byId(id),
          Option.map((row) => parseKeyScope(row.scope))
        ),
    });
    const scopeOfKey = (id: DataKeyId) =>
      keyScopes
        .get(id)
        .pipe(
          Effect.onExit((exit) =>
            Exit.isSuccess(exit) && Option.isSome(exit.value)
              ? Effect.void
              : keyScopes.invalidate(id)
          )
        );
    const accounting = yield* makeSealAccounting(store, (scope) =>
      rotate(scope)
    );
    const loader = yield* makeScopeLoader(accounting.counterOf);
    const cache = yield* makeScopeCache(
      (scope) => loader.load(scope, "first-key-only"),
      KEY_TTL
    );

    const rotate = (scope: KeyScope): Effect.Effect<ScopeKeys, KeyError> =>
      Effect.gen(function* () {
        const next = yield* loader.newKey(scope);
        const rotated = yield* store.rotate(scope, next.createdAt, next);
        yield* cache.invalidate(scope, "graceful");
        yield* Effect.logInfo(rotated ? "data key rotated" : "rotation raced");
        return yield* cache.get(scope);
      }).pipe(
        Effect.withSpan("Keyring.rotate"),
        Effect.annotateLogs({ scope })
      );

    const logSweepFailure = (cause: Cause.Cause<unknown>) =>
      Effect.logWarning("key sweep failed").pipe(
        Effect.annotateLogs({ error: summarizeCause(cause) })
      );

    yield* Effect.addFinalizer(() => accounting.flushAll);
    yield* Effect.all([cache.sweep, accounting.flushAll]).pipe(
      Effect.catchAllCause(logSweepFailure),
      Effect.repeat(Schedule.spaced(SWEEP_EVERY)),
      Effect.forkScoped
    );

    const forScope = (scope: KeyScope) =>
      cache.get(scope).pipe(
        Effect.flatMap((keys) =>
          keys.seals.pending < FLUSH_SEALS_AT
            ? Effect.succeed(keys)
            : Effect.zipRight(
                accounting.flush(keys.current.id),
                cache.get(scope)
              )
        ),
        Effect.withSpan("Keyring.forScope"),
        Effect.annotateLogs({ scope })
      );

    const create = (scope: KeyScope) =>
      Effect.gen(function* () {
        yield* loader.load(scope, "replace-destroyed");
        yield* cache.invalidate(scope, "graceful");
        return yield* cache.get(scope);
      }).pipe(
        Effect.withSpan("Keyring.create"),
        Effect.annotateLogs({ scope })
      );

    const keyById = (id: DataKeyId) =>
      Effect.gen(function* () {
        const scope = yield* scopeOfKey(id);
        if (Option.isNone(scope)) {
          return yield* new OpenError({ reason: `unknown key ${id}` });
        }
        const keys = yield* cache.get(scope.value);
        const material = keys.live.find((key) => key.id === id);
        if (material === undefined) {
          return yield* new KeyDestroyed({ keyId: id });
        }
        return material;
      }).pipe(Effect.withSpan("Keyring.keyById"), Effect.annotateLogs({ id }));

    const destroy = (scope: KeyScope) =>
      Effect.gen(function* () {
        const at = new Date(yield* Clock.currentTimeMillis);
        const destroyed = yield* store.destroyScope(scope, at);
        for (const id of destroyed) {
          accounting.forget(id);
        }
        yield* cache.invalidate(scope, "immediate");
        yield* Effect.logInfo("scope keys destroyed").pipe(
          Effect.annotateLogs({ keys: destroyed.length })
        );
        return destroyed;
      }).pipe(
        Effect.withSpan("Keyring.destroy"),
        Effect.annotateLogs({ scope })
      );

    const destroyKey = (id: DataKeyId) =>
      Effect.gen(function* () {
        const scope = yield* scopeOfKey(id);
        const at = new Date(yield* Clock.currentTimeMillis);
        yield* store.destroyKey(id, at);
        accounting.forget(id);
        if (Option.isSome(scope)) {
          yield* cache.invalidate(scope.value, "graceful");
        }
      }).pipe(
        Effect.withSpan("Keyring.destroyKey"),
        Effect.annotateLogs({ id })
      );

    const retiredBy = (at: Date) =>
      store.retiredBy(at).pipe(
        Effect.map((rows) => rows.flatMap(retiredKeyOf)),
        Effect.withSpan("Keyring.retiredBy")
      );

    const retiredKey = (id: DataKeyId) =>
      store
        .byId(id)
        .pipe(
          Effect.map(
            Option.flatMap((row) =>
              row.destroyedAt === null
                ? Option.fromNullable(retiredKeyOf(row)[0])
                : Option.none()
            )
          ),
          Effect.withSpan("Keyring.retiredKey"),
          Effect.annotateLogs({ id })
        );

    return Keyring.of({
      forScope,
      retiredBy,
      retiredKey,
      create,
      keyById,
      rotate,
      destroy,
      destroyKey,
    });
  })
);
