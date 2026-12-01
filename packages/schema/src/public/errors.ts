import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";

export class InvalidId extends Schema.TaggedError<InvalidId>()(
  "InvalidId",
  {
    id: Schema.String.annotations({
      description: "The id that was passed and could not be read.",
    }),
    message: Schema.String,
  },
  HttpApiSchema.annotations({ status: 400 })
) {}

export class Unsupported extends Schema.TaggedError<Unsupported>()(
  "Unsupported",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 422 })
) {}
