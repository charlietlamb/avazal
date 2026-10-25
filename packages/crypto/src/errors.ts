import { Schema } from "effect";

export class SealError extends Schema.TaggedError<SealError>()("SealError", {
  reason: Schema.String,
}) {}

export class OpenError extends Schema.TaggedError<OpenError>()("OpenError", {
  reason: Schema.String,
}) {}

export class KeyDestroyed extends Schema.TaggedError<KeyDestroyed>()(
  "KeyDestroyed",
  { keyId: Schema.String }
) {}

export class KeyUnavailable extends Schema.TaggedError<KeyUnavailable>()(
  "KeyUnavailable",
  { reason: Schema.String, cause: Schema.Defect }
) {}
