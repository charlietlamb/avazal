import { Schema } from "effect";

const KeySecret = Schema.TaggedStruct("Key", {
  key: Schema.Redacted(Schema.String),
});

export const OAuthSecret = Schema.TaggedStruct("OAuth", {
  accessToken: Schema.Redacted(Schema.String),
  refreshToken: Schema.Redacted(Schema.String),
  expiresAt: Schema.Date,
  clientId: Schema.String,
});
export type OAuthSecret = typeof OAuthSecret.Type;

export const RoutineSecret = Schema.TaggedStruct("Routine", {
  fireUrl: Schema.String,
  token: Schema.Redacted(Schema.String),
});
export type RoutineSecret = typeof RoutineSecret.Type;

export const Secret = Schema.Union(KeySecret, OAuthSecret, RoutineSecret);
export type Secret = typeof Secret.Type;

const LegacyKey = Schema.transform(Schema.String, KeySecret, {
  strict: true,
  decode: (key) => ({ _tag: "Key" as const, key }),
  encode: ({ key }) => key,
});

export const SealedSecret = Schema.Union(Schema.parseJson(Secret), LegacyKey);
