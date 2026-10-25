import {
  Clock,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  Schedule,
} from "effect";
import type { DataKeyId } from "./data-key-id";
import { DataKeyStore } from "./data-key-store";
import { KeyDestroyed, type KeyUnavailable, OpenError } from "./errors";
import type { KeyMaterial } from "./key-material";
import { type KeyScope, parseKeyScope } from "./scope";
import { makeScopeCache } from "./scope-cache";
import type { ScopeKeys } from "./scope-keys";
import { makeScopeLoader, SEAL_BLOCK } from "./scope-loader";

export const KEY_TTL = Duration.minutes(15);
export const ROTATE_AFTER_SEALS = 2 ** 30;
const LOW_WATER = 2 ** 14;
const SWEEP_EVERY = Duration.minutes(1);

export interface KeyringShape {
  readonly create: (
    scope: KeyScope
  ) => Effect.Effect<ScopeKeys, KeyUnavailable>;
  readonly destroy: (scope: KeyScope) => Effect.Effect<readonly DataKeyId[]>;
  readonly destroyKey: (id: DataKeyId) => Effect.Effect<void>;
  readonly forScope: (
    scope: KeyScope
  ) => Effect.Effect<ScopeKeys, KeyUnavailable>;
  readonly keyById: (
    id: DataKeyId
  ) => Effect.Effect<KeyMaterial, KeyDestroyed | KeyUnavailable | OpenError>;
  readonly rotate: (
    scope: KeyScope
  ) => Effect.Effect<ScopeKeys, KeyUnavailable>;
}

export class Keyring extends Context.Tag("@avazal/crypto/Keyring")<
  Keyring,
  KeyringShape
>() {}

export const KeyringLive = Layer.scoped(
  Keyring,
  Effect.gen(function* () {
    const store = yield* DataKeyStore;
    const loader = yield* makeScopeLoader;
    const cache = yield* makeScopeCache(loader.load, KEY_TTL);
    const reserving = yield* Effect.makeSemaphore(1);

    yield* cache.sweep.pipe(
      Effect.repeat(Schedule.spaced(SWEEP_EVERY)),
      Effect.forkScoped
    );

    const rotate = (scope: KeyScope) =>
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

    const topUp = (keys: ScopeKeys) =>
      reserving.withPermits(1)(
        Effect.gen(function* () {
          if (keys.budget.remaining > LOW_WATER) {
            return keys;
          }
          const need = SEAL_BLOCK - keys.budget.remaining;
          const total = yield* store.reserveSeals(keys.current.id, need);
          if (total > ROTATE_AFTER_SEALS) {
            return yield* rotate(keys.scope);
          }
          keys.budget.remaining += need;
          return keys;
        })
      );

    const forScope = (scope: KeyScope) =>
      cache.get(scope).pipe(
        Effect.flatMap((keys) =>
          keys.budget.remaining > LOW_WATER ? Effect.succeed(keys) : topUp(keys)
        ),
        Effect.withSpan("Keyring.forScope"),
        Effect.annotateLogs({ scope })
      );

    const keyById = (id: DataKeyId) =>
      Effect.gen(function* () {
        const row = yield* store.byId(id);
        if (Option.isNone(row)) {
          return yield* new OpenError({ reason: `unknown key ${id}` });
        }
        if (row.value.destroyedAt !== null) {
          return yield* new KeyDestroyed({ keyId: id });
        }
        const keys = yield* cache.get(parseKeyScope(row.value.scope));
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
        const row = yield* store.byId(id);
        const at = new Date(yield* Clock.currentTimeMillis);
        yield* store.destroyKey(id, at);
        if (Option.isSome(row)) {
          yield* cache.invalidate(parseKeyScope(row.value.scope), "graceful");
        }
      }).pipe(
        Effect.withSpan("Keyring.destroyKey"),
        Effect.annotateLogs({ id })
      );

    return Keyring.of({
      forScope,
      create: forScope,
      keyById,
      rotate,
      destroy,
      destroyKey,
    });
  })
);
