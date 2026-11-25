import { Schema } from "effect";

export class DemoUnavailable extends Schema.TaggedError<DemoUnavailable>()(
  "DemoUnavailable",
  { reason: Schema.String }
) {}
