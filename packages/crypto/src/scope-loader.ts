import { randomUUID } from "node:crypto";
import { Clock, Effect, Redacted } from "effect";
import { DataKeyId } from "./data-key-id";
import {
  type DataKeyRow,
  DataKeyStore,
  type NewDataKey,
} from "./data-key-store";
import { KeyUnavailable } from "./errors";
import { deriveKeyMaterial } from "./key-material";
import { KeyProvider } from "./key-provider";
import type { KeyScope } from "./scope";
import type { ScopeKeys } from "./scope-keys";

export const SEAL_BLOCK = 2 ** 16;

const isCurrent = (row: DataKeyRow) =>
  row.retiredAt === null && row.destroyedAt === null;

export const makeScopeLoader = Effect.gen(function* () {
  const store = yield* DataKeyStore;
  const provider = yield* KeyProvider;

  const newKey = (scope: KeyScope) =>
    Effect.gen(function* () {
      const generated = yield* provider.generate(scope);
      Redacted.value(generated.plaintext).fill(0);
      Redacted.unsafeWipe(generated.plaintext);
      const key: NewDataKey = {
        id: DataKeyId.make(randomUUID()),
        scope,
        kmsKeyId: generated.masterKeyId,
        wrappedKey: generated.wrapped,
        sealsReserved: SEAL_BLOCK,
        createdAt: new Date(yield* Clock.currentTimeMillis),
      };
      return key;
    });

  const materialOf = (scope: KeyScope, row: DataKeyRow, wrapped: Uint8Array) =>
    provider
      .unwrap(scope, row.kmsKeyId, wrapped)
      .pipe(
        Effect.map((plaintext) =>
          deriveKeyMaterial(DataKeyId.make(row.id), plaintext)
        )
      );

  const ensureCurrent = (scope: KeyScope) =>
    Effect.gen(function* () {
      const rows = yield* store.scopeKeys(scope);
      if (rows.some(isCurrent)) {
        return { rows, minted: undefined };
      }
      const minted = yield* newKey(scope);
      const inserted = yield* store.insertCurrent(minted);
      return {
        rows: yield* store.scopeKeys(scope),
        minted: inserted ? minted.id : undefined,
      };
    });

  const load = (scope: KeyScope) =>
    Effect.gen(function* () {
      const { rows, minted } = yield* ensureCurrent(scope);
      const current = rows.find(isCurrent);
      if (current === undefined) {
        return yield* new KeyUnavailable({
          reason: "scope has no current key",
          cause: null,
        });
      }
      const live = yield* Effect.forEach(
        rows.flatMap((row) =>
          row.destroyedAt === null && row.wrappedKey !== null
            ? [materialOf(scope, row, row.wrappedKey)]
            : []
        ),
        (material) => material,
        { concurrency: "unbounded" }
      );
      const currentMaterial = live.find((key) => key.id === current.id);
      if (currentMaterial === undefined) {
        return yield* new KeyUnavailable({
          reason: "current key has no wrapped key",
          cause: null,
        });
      }
      const keys: ScopeKeys = {
        scope,
        current: currentMaterial,
        live,
        destroyed: new Set(
          rows.filter((row) => row.destroyedAt !== null).map((row) => row.id)
        ),
        budget: { remaining: minted === current.id ? SEAL_BLOCK : 0 },
      };
      return keys;
    }).pipe(Effect.withSpan("Keyring.load"), Effect.annotateLogs({ scope }));

  return { load, newKey };
});
