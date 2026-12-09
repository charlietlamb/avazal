import { Clock, Deferred, Duration, Effect, Exit } from "effect";
import type { KeyDestroyed, KeyUnavailable } from "../errors";
import { wipeKeyMaterial } from "../keys/key-material";
import type { KeyScope } from "./scope";
import type { ScopeKeys } from "./scope-keys";

const WIPE_GRACE = Duration.minutes(2);

export type Invalidation = "graceful" | "immediate";

type LoadError = KeyDestroyed | KeyUnavailable;

interface Entry {
  readonly deferred: Deferred.Deferred<ScopeKeys, LoadError>;
  readonly expiresAt: number;
  value: ScopeKeys | undefined;
}

interface Retiring {
  readonly entry: Entry;
  readonly wipeAt: number;
}

const wipe = (keys: ScopeKeys) => {
  for (const material of keys.live) {
    wipeKeyMaterial(material);
  }
};

export const makeScopeCache = (
  load: (scope: KeyScope) => Effect.Effect<ScopeKeys, LoadError>,
  ttl: Duration.Duration
) =>
  Effect.sync(() => {
    const entries = new Map<KeyScope, Entry>();
    const retiring: Retiring[] = [];
    const grace = Duration.toMillis(WIPE_GRACE);

    const retire = (scope: KeyScope, entry: Entry, wipeAt: number) => {
      if (entries.get(scope) === entry) {
        entries.delete(scope);
      }
      retiring.push({ entry, wipeAt });
    };

    const wipeDue = (now: number) => {
      for (let index = retiring.length - 1; index >= 0; index -= 1) {
        const item = retiring[index];
        if (item !== undefined && item.wipeAt <= now) {
          if (item.entry.value !== undefined) {
            wipe(item.entry.value);
          }
          retiring.splice(index, 1);
        }
      }
    };

    const fill = (scope: KeyScope, entry: Entry) =>
      load(scope).pipe(
        Effect.onExit((exit) =>
          Effect.gen(function* () {
            if (Exit.isSuccess(exit)) {
              entry.value = exit.value;
            } else if (entries.get(scope) === entry) {
              entries.delete(scope);
            }
            yield* Deferred.done(entry.deferred, exit);
          })
        ),
        Effect.ignore,
        Effect.forkDaemon
      );

    const claim = (
      scope: KeyScope,
      fresh: Deferred.Deferred<ScopeKeys, LoadError>,
      now: number
    ) =>
      Effect.suspend(() => {
        const cached = entries.get(scope);
        if (cached !== undefined && cached.expiresAt > now) {
          return Deferred.await(cached.deferred);
        }
        if (cached !== undefined) {
          retire(scope, cached, now + grace);
        }
        const entry: Entry = {
          deferred: fresh,
          expiresAt: now + Duration.toMillis(ttl),
          value: undefined,
        };
        entries.set(scope, entry);
        return fill(scope, entry).pipe(Effect.zipRight(Deferred.await(fresh)));
      });

    const get = (scope: KeyScope) =>
      Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        const cached = entries.get(scope);
        if (cached?.value !== undefined && cached.expiresAt > now) {
          return cached.value;
        }
        const fresh = yield* Deferred.make<ScopeKeys, LoadError>();
        return yield* claim(scope, fresh, now);
      });

    const invalidate = (scope: KeyScope, mode: Invalidation) =>
      Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        const cached = entries.get(scope);
        if (cached !== undefined) {
          retire(scope, cached, mode === "immediate" ? now : now + grace);
        }
        wipeDue(now);
      });

    const sweep = Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis;
      for (const [scope, entry] of entries) {
        if (entry.expiresAt <= now && entry.value !== undefined) {
          retire(scope, entry, now + grace);
        }
      }
      wipeDue(now);
    });

    return { get, invalidate, sweep };
  });
