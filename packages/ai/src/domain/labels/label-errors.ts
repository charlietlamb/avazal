import { Schema } from "effect";

export class LabelNotFound extends Schema.TaggedError<LabelNotFound>()(
  "LabelNotFound",
  {}
) {}

export class ThreadNotFound extends Schema.TaggedError<ThreadNotFound>()(
  "ThreadNotFound",
  {}
) {}
