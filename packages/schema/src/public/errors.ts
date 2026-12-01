import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";

export class InvalidId extends Schema.TaggedError<InvalidId>()(
  "InvalidId",
  { id: Schema.String, message: Schema.String },
  HttpApiSchema.annotations({ status: 400 })
) {}

export class Unsupported extends Schema.TaggedError<Unsupported>()(
  "Unsupported",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 422 })
) {}
