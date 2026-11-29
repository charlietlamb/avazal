import { Schema } from "effect";

export class RateLimited extends Schema.TaggedError<RateLimited>()(
  "RateLimited",
  { retryAfter: Schema.DurationFromMillis }
) {}

export class AuthRevoked extends Schema.TaggedError<AuthRevoked>()(
  "AuthRevoked",
  {}
) {}

export class Transient extends Schema.TaggedError<Transient>()("Transient", {
  reason: Schema.String,
}) {}

export class ProviderNotVisible extends Schema.TaggedError<ProviderNotVisible>()(
  "ProviderNotVisible",
  {
    reason: Schema.String,
  }
) {}
