import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { AskId } from "./ids";
import { Text } from "./text";

export class EventNotFound extends Schema.TaggedError<EventNotFound>()(
  "EventNotFound",
  { ref: Text(512), hint: Schema.String },
  HttpApiSchema.annotations({ status: 404 })
) {}

export class WorkNotFound extends Schema.TaggedError<WorkNotFound>()(
  "WorkNotFound",
  { ref: Text(512), hint: Schema.String },
  HttpApiSchema.annotations({ status: 404 })
) {}

export class AskNotFound extends Schema.TaggedError<AskNotFound>()(
  "AskNotFound",
  { ask: AskId, hint: Schema.String },
  HttpApiSchema.annotations({ status: 404 })
) {}

export class NoteUnread extends Schema.TaggedError<NoteUnread>()(
  "NoteUnread",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 503 })
) {}

export class CursorRejected extends Schema.TaggedError<CursorRejected>()(
  "CursorRejected",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 400 })
) {}

export class BatchTooLarge extends Schema.TaggedError<BatchTooLarge>()(
  "BatchTooLarge",
  { max: Schema.Number, hint: Schema.String },
  HttpApiSchema.annotations({ status: 413 })
) {}

export class StoreUnavailable extends Schema.TaggedError<StoreUnavailable>()(
  "StoreUnavailable",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 503 })
) {}
