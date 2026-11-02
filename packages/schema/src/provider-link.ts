import { Schema } from "effect";

export const ProviderLink = Schema.Struct({
  appUrl: Schema.String,
  webUrl: Schema.String,
});
export type ProviderLink = typeof ProviderLink.Type;
