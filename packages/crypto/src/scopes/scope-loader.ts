import { randomUUID } from "node:crypto";
import { Clock, Effect, Redacted } from "effect";
import { KeyDestroyed, KeyUnavailable } from "../errors";
import { DataKeyId } from "../keys/data-keys/data-key-id";
import {
  type DataKeyRow,
  DataKeyStore,
  isCurrentKey,
  type NewDataKey,
} from "../keys/data-keys/data-key-store";
import { deriveKeyMaterial } from "../keys/key-material";
import { KeyProvider } from "../keys/key-provider";
import type { KeyScope } from "./scope";
import type { ScopeKeys, SealCounter } from "./scope-keys";

export type Minting = "first-key-only" | "replace-destroyed";

const mayMint = (rows: readonly DataKeyRow[], minting: Minting) =>
  rows.length === 0 || minting === "replace-destroyed";

export const makeScopeLoader = (
  counterOf: (id: DataKeyId, scope: KeyScope) => SealCounter
) =>
  Effect.gen(function* () {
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
          sealsReserved: 0,
          createdAt: new Date(yield* Clock.currentTimeMillis),
        };
        return key;
      });

    const materialOf = (
      scope: KeyScope,
      row: DataKeyRow,
      wrapped: Uint8Array
    ) =>
      provider
        .unwrap(scope, row.kmsKeyId, wrapped)
        .pipe(
          Effect.map((plaintext) =>
            deriveKeyMaterial(DataKeyId.make(row.id), plaintext)
          )
        );

    const ensureCurrent = (scope: KeyScope, minting: Minting) =>
      Effect.gen(function* () {
        const rows = yield* store.scopeKeys(scope);
        if (rows.some(isCurrentKey) || !mayMint(rows, minting)) {
          return rows;
        }
        yield* store.insertCurrent(yield* newKey(scope));
        return yield* store.scopeKeys(scope);
      });

    const load = (scope: KeyScope, minting: Minting) =>
      Effect.gen(function* () {
        const rows = yield* ensureCurrent(scope, minting);
        const current = rows.find(isCurrentKey);
        if (current === undefined) {
          const last = rows.at(-1);
          return yield* last === undefined
            ? new KeyUnavailable({ reason: "scope has no key", cause: null })
            : new KeyDestroyed({ keyId: last.id });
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
          seals: counterOf(currentMaterial.id, scope),
        };
        return keys;
      }).pipe(Effect.withSpan("Keyring.load"), Effect.annotateLogs({ scope }));

    return { load, newKey };
  });
