import { Schema } from "effect";

export class NotPermitted extends Schema.TaggedError<NotPermitted>()(
  "NotPermitted",
  {}
) {}
