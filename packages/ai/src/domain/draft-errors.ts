import { Schema } from "effect";

export class DraftNotFound extends Schema.TaggedError<DraftNotFound>()(
  "DraftNotFound",
  {}
) {}

export class ReplyThreadNotFound extends Schema.TaggedError<ReplyThreadNotFound>()(
  "ReplyThreadNotFound",
  {}
) {}

export class ReplyRecipientsInvalid extends Schema.TaggedError<ReplyRecipientsInvalid>()(
  "ReplyRecipientsInvalid",
  { invalid: Schema.Array(Schema.String) }
) {}

export class GapsUnfilled extends Schema.TaggedError<GapsUnfilled>()(
  "GapsUnfilled",
  { gaps: Schema.Number }
) {}

export const DraftConflictReason = Schema.Literal(
  "closed",
  "stale",
  "superseded",
  "sending"
);
export type DraftConflictReason = typeof DraftConflictReason.Type;

export class DraftConflict extends Schema.TaggedError<DraftConflict>()(
  "DraftConflict",
  { reason: DraftConflictReason }
) {}
