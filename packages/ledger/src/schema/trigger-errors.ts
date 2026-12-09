import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { FireId, TriggerId } from "./ids";

export class TriggerNotFound extends Schema.TaggedError<TriggerNotFound>()(
  "TriggerNotFound",
  { id: TriggerId, hint: Schema.String },
  HttpApiSchema.annotations({ status: 404 })
) {}

export class OrganizationAdminRequired extends Schema.TaggedError<OrganizationAdminRequired>()(
  "OrganizationAdminRequired",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 403 })
) {}

export class TriggerUnsupported extends Schema.TaggedError<TriggerUnsupported>()(
  "TriggerUnsupported",
  { problems: Schema.Array(Schema.String), hint: Schema.String },
  HttpApiSchema.annotations({ status: 422 })
) {}

export class TriggerQuotaReached extends Schema.TaggedError<TriggerQuotaReached>()(
  "TriggerQuotaReached",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 429 })
) {}

export class RunNotFound extends Schema.TaggedError<RunNotFound>()(
  "RunNotFound",
  { id: FireId, hint: Schema.String },
  HttpApiSchema.annotations({ status: 404 })
) {}

export class RunNotRetryable extends Schema.TaggedError<RunNotRetryable>()(
  "RunNotRetryable",
  { id: FireId, hint: Schema.String },
  HttpApiSchema.annotations({ status: 409 })
) {}
