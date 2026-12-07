import { DateTime, Effect, Layer, Option } from "effect";
import { LedgerDatabase } from "../../db/ledger-database";
import { KeyNotFound, KeyQuotaReached } from "../../schema/key-errors";
import {
  type KeyCreate,
  type KeyId,
  type KeyKind,
  MAX_KEYS,
} from "../../schema/keys";
import { insertKey, listKeys, revokeKey, touchKey } from "./key-repository";
import {
  displayPrefix,
  hashSecret,
  hasKeyPrefix,
  newKeyId,
  newSecret,
} from "./key-secret";
import { KeyStore } from "./key-store";

const span = (name: string, orgId?: string) =>
  Effect.withSpan(`KeyStore.${name}`, { attributes: { orgId } });

export const KeyStoreLive = Layer.effect(
  KeyStore,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;

    const create = (
      orgId: string,
      createdBy: string,
      kind: KeyKind,
      input: KeyCreate
    ) =>
      Effect.gen(function* () {
        const createdAt = yield* DateTime.now;
        const secret = newSecret(kind);
        const key = yield* insertKey(db, {
          createdAt,
          createdBy,
          expiresAt:
            input.expiresInDays === undefined
              ? undefined
              : DateTime.add(createdAt, { days: input.expiresInDays }),
          hash: hashSecret(secret),
          id: newKeyId(),
          kind,
          name: input.name,
          orgId,
          prefix: displayPrefix(secret),
          scopes: input.scopes,
        });
        if (Option.isNone(key)) {
          return yield* new KeyQuotaReached({
            hint: `You have ${MAX_KEYS} active keys. Revoke one you no longer use with keys.revoke.`,
          });
        }
        return { key: key.value, secret };
      }).pipe(span("create", orgId));

    const revoke = (orgId: string, createdBy: string, id: KeyId) =>
      Effect.gen(function* () {
        const revoked = yield* revokeKey(
          db,
          orgId,
          createdBy,
          id,
          yield* DateTime.now
        );
        return yield* Option.match(revoked, {
          onNone: () =>
            Effect.fail(
              new KeyNotFound({
                id,
                hint: "Pass the id of an active key you created",
              })
            ),
          onSome: Effect.succeed,
        });
      }).pipe(span("revoke", orgId));

    const verify = (secret: string) =>
      Effect.gen(function* () {
        if (!hasKeyPrefix(secret)) {
          return Option.none();
        }
        return yield* touchKey(db, hashSecret(secret), yield* DateTime.now);
      }).pipe(span("verify"));

    return KeyStore.of({
      create,
      list: (orgId, createdBy) =>
        listKeys(db, orgId, createdBy).pipe(span("list", orgId)),
      revoke,
      verify,
    });
  })
);
