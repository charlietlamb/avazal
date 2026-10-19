import { Schema } from "effect";

export class ComposeNotFound extends Schema.TaggedError<ComposeNotFound>()(
  "ComposeNotFound",
  {}
) {}

export class SenderMailboxMissing extends Schema.TaggedError<SenderMailboxMissing>()(
  "SenderMailboxMissing",
  {}
) {}

export class RecipientsInvalid extends Schema.TaggedError<RecipientsInvalid>()(
  "RecipientsInvalid",
  { invalid: Schema.Array(Schema.String) }
) {}
