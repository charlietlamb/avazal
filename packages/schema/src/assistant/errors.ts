import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";

export class OwedNotFound extends Schema.TaggedError<OwedNotFound>()(
  "OwedNotFound",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 404 })
) {}
