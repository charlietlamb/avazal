import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { KeyId, KeyKind, KeyScopes } from "./keys";
import { Text } from "./text";

export class KeyNotFound extends Schema.TaggedError<KeyNotFound>()(
  "KeyNotFound",
  { id: KeyId, hint: Schema.String },
  HttpApiSchema.annotations({ status: 404 })
) {}

export class KeyQuotaReached extends Schema.TaggedError<KeyQuotaReached>()(
  "KeyQuotaReached",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 429 })
) {}

export const VerifiedKey = Schema.Struct({
  orgId: Text(96),
  id: KeyId,
  kind: KeyKind,
  scopes: KeyScopes,
  createdBy: Text(96),
  createdAt: Schema.DateTimeUtc,
});
export type VerifiedKey = typeof VerifiedKey.Type;
