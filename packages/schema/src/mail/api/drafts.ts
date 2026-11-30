import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";

export class InvalidRecipients extends Schema.TaggedError<InvalidRecipients>()(
  "InvalidRecipients",
  { invalid: Schema.Array(Schema.String) },
  HttpApiSchema.annotations({ status: 400 })
) {}
