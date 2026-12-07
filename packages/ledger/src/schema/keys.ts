import { Schema } from "effect";
import { LedgerScope } from "./oauth-scopes";
import { Text, TypedName } from "./text";

export const KEY_PREFIXES = { api: "avl_", run: "avr_" } as const;

export const KeyKind = Schema.Literal("api", "run");
export type KeyKind = typeof KeyKind.Type;

export const KeyId = Text(96).pipe(
  Schema.pattern(/^key_[0-9a-z]{26}$/),
  Schema.brand("KeyId")
);
export type KeyId = typeof KeyId.Type;

const GrantedScope = LedgerScope.pipe(
  Schema.filter((scope) => scope !== "offline_access" || "Keys never refresh")
);

export const KeyScopes = Schema.Array(GrantedScope).pipe(
  Schema.minItems(1),
  Schema.maxItems(LedgerScope.literals.length)
);

export const ApiKey = Schema.Struct({
  id: KeyId,
  name: Text(100),
  prefix: Text(16),
  scopes: KeyScopes,
  createdAt: Schema.DateTimeUtc,
  expiresAt: Schema.optional(Schema.DateTimeUtc),
  lastUsedAt: Schema.optional(Schema.DateTimeUtc),
});
export type ApiKey = typeof ApiKey.Type;

export const MAX_KEYS = 100;

export const KeyCreate = Schema.Struct({
  name: TypedName(100),
  scopes: KeyScopes.pipe(
    Schema.filter(
      (scopes) =>
        new Set(scopes).size === scopes.length || "Name each scope once"
    )
  ),
  expiresInDays: Schema.optional(Schema.Int.pipe(Schema.between(1, 365))),
});
export type KeyCreate = typeof KeyCreate.Type;

export const CreatedKey = Schema.Struct({ key: ApiKey, secret: Text(128) });
export type CreatedKey = typeof CreatedKey.Type;

export const KeyRef = Schema.Struct({ id: KeyId });

export const Keys = Schema.Struct({
  items: Schema.Array(ApiKey).pipe(Schema.maxItems(MAX_KEYS)),
});
