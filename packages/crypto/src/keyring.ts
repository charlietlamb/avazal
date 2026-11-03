import {
  Clock,
  Context,
  Duration,
  Effect,
  Layer,
  Option,
  Schedule,
} from "effect";
import { DataKeyId } from "./data-key-id";
import { DataKeyStore } from "./data-key-store";
import { KeyDestroyed, type KeyUnavailable, OpenError } from "./errors";
import type { KeyMaterial } from "./key-material";
import { type KeyScope, parseKeyScope } from "./scope";
import { makeScopeCache } from "./scope-cache";
import type { ScopeKeys, SealCounter } from "./scope-keys";
import { makeScopeLoader } from "./scope-loader";

export const KEY_TTL = Duration.minutes(15);
export const ROTATE_AFTER_SEALS = 2 ** 30;
export const FLUSH_SEALS_AT = 2 ** 12;
const SWEEP_EVERY = Duration.minutes(1);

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
  readonly rotate: (scope: KeyScope) => Effect.Effect<ScopeKeys, KeyError>;
}

export class Keyring extends Context.Tag("@avazal/crypto/Keyring")<
  Keyring,
  KeyringShape
>() {}

interface Counted {
  readonly counter: SealCounter;
  readonly scope: KeyScope;
}

export const KeyringLive = Layer.scoped(
  Keyring,
  Effect.gen(function* () {
    const store = yield* DataKeyStore;
    const counters = new Map<DataKeyId, Counted>();
    const scopesOfKeys = new Map<DataKeyId, KeyScope>();
    const counterOf = (id: DataKeyId, scope: KeyScope) => {
      const known = counters.get(id);
      if (known !== undefined) {
        return known.counter;
      }
      const counted: Counted = { scope, counter: { pending: 0 } };
      counters.set(id, counted);
      return counted.counter;
    };
    const loader = yield* makeScopeLoader(counterOf);
    const cache = yield* makeScopeCache(
      (scope) => loader.load(scope, "first-key-only"),
      KEY_TTL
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

    const flush = (id: DataKeyId) =>
      Effect.gen(function* () {
        const counted = counters.get(id);
        const taken = counted?.counter.pending ?? 0;
        if (counted === undefined || taken === 0) {
          return;
        }
        counted.counter.pending -= taken;
        const total = yield* store.reserveSeals(id, taken);
        if (total > ROTATE_AFTER_SEALS) {
          counters.delete(id);
          yield* rotate(counted.scope);
        }
      });

    const flushAll = Effect.suspend(() =>
      Effect.forEach([...counters.keys()], (id) =>
        flush(id).pipe(
          Effect.catchAll((error) =>
            Effect.logWarning("seal count flush failed").pipe(
              Effect.annotateLogs({ id, error: error._tag })
            )
          )
        )
      )
    );

    yield* Effect.addFinalizer(() => flushAll);
    yield* Effect.all([cache.sweep, flushAll]).pipe(
      Effect.repeat(Schedule.spaced(SWEEP_EVERY)),
      Effect.forkScoped
    );

    const forScope = (scope: KeyScope) =>
      cache.get(scope).pipe(
        Effect.flatMap((keys) =>
          keys.seals.pending < FLUSH_SEALS_AT
            ? Effect.succeed(keys)
            : Effect.zipRight(flush(keys.current.id), cache.get(scope))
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

    const scopeOfKey = (id: DataKeyId) =>
      Effect.gen(function* () {
        const known = scopesOfKeys.get(id);
        if (known !== undefined) {
          return Option.some(known);
        }
        const row = yield* store.byId(id);
        return Option.map(row, (found) => {
          const scope = parseKeyScope(found.scope);
          scopesOfKeys.set(id, scope);
          return scope;
        });
      });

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
          counters.delete(id);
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
        counters.delete(id);
        if (Option.isSome(scope)) {
          yield* cache.invalidate(scope.value, "graceful");
        }
      }).pipe(
        Effect.withSpan("Keyring.destroyKey"),
        Effect.annotateLogs({ id })
      );

    const retiredBy = (at: Date) =>
      store.retiredBy(at).pipe(
        Effect.map((rows) =>
          rows.flatMap((row): RetiredKey[] =>
            row.retiredAt === null
              ? []
              : [
                  {
                    id: DataKeyId.make(row.id),
                    scope: parseKeyScope(row.scope),
                    retiredAt: row.retiredAt,
                  },
                ]
          )
        ),
        Effect.withSpan("Keyring.retiredBy")
      );

    return Keyring.of({
      forScope,
      retiredBy,
      create,
      keyById,
      rotate,
      destroy,
      destroyKey,
    });
  })
);
