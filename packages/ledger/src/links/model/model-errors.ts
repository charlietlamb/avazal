import { Schema } from "effect";

export class LinkModelRejected extends Schema.TaggedError<LinkModelRejected>()(
  "LinkModelRejected",
  { version: Schema.String, reason: Schema.String }
) {}
