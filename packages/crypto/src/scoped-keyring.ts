import { Effect } from "effect";
import { Keyring } from "./keyring";
import type { KeyScope } from "./scope";
import type { ScopeKeys } from "./scope-keys";

export interface LoadedKeys {
  readonly of: (id: string) => ScopeKeys;
}

export interface ScopedKeyring {
  readonly many: (ids: Iterable<string>) => Effect.Effect<LoadedKeys>;
  readonly one: (id: string) => Effect.Effect<ScopeKeys>;
}

const loadedFrom = (
  label: (id: string) => KeyScope,
  loaded: ReadonlyMap<string, ScopeKeys>
): LoadedKeys => ({
  of: (id) => {
    const keys = loaded.get(id);
    if (keys === undefined) {
      throw new Error(`keys for ${label(id)} were not loaded`);
    }
    return keys;
  },
});

export const scopedKeyring = (
  toScope: (id: string) => KeyScope
): Effect.Effect<ScopedKeyring, never, Keyring> =>
  Effect.map(Keyring, (keyring) => {
    const one = (id: string) =>
      keyring.forScope(toScope(id)).pipe(Effect.orDie);
    return {
      one,
      many: (ids) =>
        Effect.forEach(
          new Set(ids),
          (id) => Effect.map(one(id), (keys) => [id, keys] as const),
          { concurrency: "unbounded" }
        ).pipe(Effect.map((entries) => loadedFrom(toScope, new Map(entries)))),
    };
  });

export const openRows = <Row, A>(
  keyring: ScopedKeyring,
  rows: readonly Row[],
  scopeIdOf: (row: Row) => string,
  open: (keys: ScopeKeys, row: Row) => A
): Effect.Effect<A[]> =>
  Effect.map(keyring.many(rows.map(scopeIdOf)), (keys) =>
    rows.map((row) => open(keys.of(scopeIdOf(row)), row))
  );
