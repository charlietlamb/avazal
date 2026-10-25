import { Effect, Layer, Option } from "effect";
import { DataKeyId } from "./data-key-id";
import {
  type DataKeyRow,
  DataKeyStore,
  type NewDataKey,
} from "./data-key-store";
import type { KeyScope } from "./scope";

const isCurrent = (row: DataKeyRow) =>
  row.retiredAt === null && row.destroyedAt === null;

export const MemoryDataKeyStoreLive = Layer.sync(DataKeyStore, () => {
  const rows = new Map<string, DataKeyRow>();
  const ofScope = (scope: KeyScope) =>
    [...rows.values()]
      .filter((row) => row.scope === scope)
      .toSorted((left, right) => left.version - right.version);
  const insert = (key: NewDataKey) => {
    const existing = ofScope(key.scope);
    if (existing.some(isCurrent)) {
      return false;
    }
    rows.set(key.id, {
      ...key,
      version: (existing.at(-1)?.version ?? 0) + 1,
      retiredAt: null,
      destroyedAt: null,
    });
    return true;
  };
  const update = (id: string, change: Partial<DataKeyRow>) => {
    const row = rows.get(id);
    if (row !== undefined) {
      rows.set(id, { ...row, ...change });
    }
  };
  return DataKeyStore.of({
    scopeKeys: (scope) => Effect.sync(() => ofScope(scope)),
    byId: (id) => Effect.sync(() => Option.fromNullable(rows.get(id))),
    insertCurrent: (key) => Effect.sync(() => insert(key)),
    rotate: (scope, retiredAt, next) =>
      Effect.sync(() => {
        for (const row of ofScope(scope).filter(isCurrent)) {
          update(row.id, { retiredAt });
        }
        return insert(next);
      }),
    reserveSeals: (id, count) =>
      Effect.sync(() => {
        const row = rows.get(id);
        if (row === undefined) {
          return Number.POSITIVE_INFINITY;
        }
        update(id, { sealsReserved: row.sealsReserved + count });
        return row.sealsReserved + count;
      }),
    destroyScope: (scope, at) =>
      Effect.sync(() =>
        ofScope(scope)
          .filter((row) => row.destroyedAt === null)
          .map((row) => {
            update(row.id, { wrappedKey: null, destroyedAt: at });
            return DataKeyId.make(row.id);
          })
      ),
    destroyKey: (id, at) =>
      Effect.sync(() => update(id, { wrappedKey: null, destroyedAt: at })),
    retiredBefore: (at) =>
      Effect.sync(() =>
        [...rows.values()].filter(
          (row) =>
            row.retiredAt !== null &&
            row.retiredAt < at &&
            row.destroyedAt === null
        )
      ),
  });
});
