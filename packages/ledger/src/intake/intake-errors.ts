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

export class SlackReinstallRequired extends Schema.TaggedError<SlackReinstallRequired>()(
  "SlackReinstallRequired",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 409 })
) {}

export class SourceNotRemovable extends Schema.TaggedError<SourceNotRemovable>()(
  "SourceNotRemovable",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 409 })
) {}

export class KindUnsupported extends Schema.TaggedError<KindUnsupported>()(
  "KindUnsupported",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 409 })
) {}

export class SourceDisconnected extends Schema.TaggedError<SourceDisconnected>()(
  "SourceDisconnected",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 409 })
) {}

export class ProviderNotConfigured extends Schema.TaggedError<ProviderNotConfigured>()(
  "ProviderNotConfigured",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 409 })
) {}

export class ProviderUnreachable extends Schema.TaggedError<ProviderUnreachable>()(
  "ProviderUnreachable",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 502 })
) {}
