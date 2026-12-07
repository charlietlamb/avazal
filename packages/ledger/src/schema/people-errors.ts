import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { ActorKey } from "./envelope";
import { PersonId } from "./ids";

export class JoinNotFound extends Schema.TaggedError<JoinNotFound>()(
  "JoinNotFound",
  { actor: ActorKey, personId: PersonId, hint: Schema.String },
  HttpApiSchema.annotations({ status: 404 })
) {}

export class PersonNotFound extends Schema.TaggedError<PersonNotFound>()(
  "PersonNotFound",
  { personId: PersonId, hint: Schema.String },
  HttpApiSchema.annotations({ status: 404 })
) {}

export class MemberNotMovable extends Schema.TaggedError<MemberNotMovable>()(
  "MemberNotMovable",
  { personId: PersonId, hint: Schema.String },
  HttpApiSchema.annotations({ status: 409 })
) {}
