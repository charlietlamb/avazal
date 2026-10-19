import { Schema } from "effect";

export class ComposeNotFound extends Schema.TaggedError<ComposeNotFound>()(
  "ComposeNotFound",
  {}
) {}

export class SenderMailboxMissing extends Schema.TaggedError<SenderMailboxMissing>()(
  "SenderMailboxMissing",
  {}
) {}

export class RecipientsMissing extends Schema.TaggedError<RecipientsMissing>()(
  "RecipientsMissing",
  {}
) {}

export class ComposeSending extends Schema.TaggedError<ComposeSending>()(
  "ComposeSending",
  {}
) {}

export class SenderAliasMissing extends Schema.TaggedError<SenderAliasMissing>()(
  "SenderAliasMissing",
  { email: Schema.String }
) {}
