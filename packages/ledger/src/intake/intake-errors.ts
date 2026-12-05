import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";

export class SourceNotFound extends Schema.TaggedError<SourceNotFound>()(
  "SourceNotFound",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 404 })
) {}

export class SignatureRejected extends Schema.TaggedError<SignatureRejected>()(
  "SignatureRejected",
  { reason: Schema.Literal("unsigned", "signature", "stale") },
  HttpApiSchema.annotations({ status: 401 })
) {}

export class DeliveryTooLarge extends Schema.TaggedError<DeliveryTooLarge>()(
  "DeliveryTooLarge",
  { limitBytes: Schema.Int },
  HttpApiSchema.annotations({ status: 413 })
) {}

export class RateLimited extends Schema.TaggedError<RateLimited>()(
  "RateLimited",
  { retryAfterSeconds: Schema.Int },
  HttpApiSchema.annotations({ status: 429 })
) {}

export class MappingUnsupported extends Schema.TaggedError<MappingUnsupported>()(
  "MappingUnsupported",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 400 })
) {}

export class SourceQuotaReached extends Schema.TaggedError<SourceQuotaReached>()(
  "SourceQuotaReached",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 429 })
) {}

export class GithubAppActive extends Schema.TaggedError<GithubAppActive>()(
  "GithubAppActive",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 409 })
) {}

export class GithubManualRetired extends Schema.TaggedError<GithubManualRetired>()(
  "GithubManualRetired",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 409 })
) {}
