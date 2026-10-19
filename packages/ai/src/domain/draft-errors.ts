import { Schema } from "effect";

export class DraftNotFound extends Schema.TaggedError<DraftNotFound>()(
  "DraftNotFound",
  {}
) {}

export class ReplyThreadNotFound extends Schema.TaggedError<ReplyThreadNotFound>()(
  "ReplyThreadNotFound",
  {}
) {}

export class GapsUnfilled extends Schema.TaggedError<GapsUnfilled>()(
  "GapsUnfilled",
  { gaps: Schema.Number }
) {}
