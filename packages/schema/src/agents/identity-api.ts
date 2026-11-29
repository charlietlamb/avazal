import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";

export class IdentityNotFound extends Schema.TaggedError<IdentityNotFound>()(
  "IdentityNotFound",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 404 })
) {}

export class HandleTaken extends Schema.TaggedError<HandleTaken>()(
  "HandleTaken",
  { field: Schema.Literal("name", "handle"), message: Schema.String },
  HttpApiSchema.annotations({ status: 409 })
) {}

export class IdentityInvalid extends Schema.TaggedError<IdentityInvalid>()(
  "IdentityInvalid",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 422 })
) {}
export const IDENTITIES_PATH = "/v1/agents/identities";
