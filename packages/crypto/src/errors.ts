import { Data, Schema } from "effect";

export class SealedTableInvariant extends Data.TaggedError(
  "SealedTableInvariant"
)<{
  readonly reason:
    | "duplicate-registration"
    | "missing-column"
    | "partial-search-write";
  readonly message: string;
}> {}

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
