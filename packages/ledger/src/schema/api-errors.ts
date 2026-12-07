import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { LedgerScope } from "./oauth-scopes";

export class KeyRequired extends Schema.TaggedError<KeyRequired>()(
  "KeyRequired",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 401 })
) {}

export class ScopeRequired extends Schema.TaggedError<ScopeRequired>()(
  "ScopeRequired",
  { scope: LedgerScope, hint: Schema.String },
  HttpApiSchema.annotations({ status: 403 })
) {}

export class CredentialRefused extends Schema.TaggedError<CredentialRefused>()(
  "CredentialRefused",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 403 })
) {}

export class BodyRejected extends Schema.TaggedError<BodyRejected>()(
  "BodyRejected",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 400 })
) {}

export class AdminRequired extends Schema.TaggedError<AdminRequired>()(
  "AdminRequired",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 403 })
) {}

export class PersonRequired extends Schema.TaggedError<PersonRequired>()(
  "PersonRequired",
  { hint: Schema.String },
  HttpApiSchema.annotations({ status: 403 })
) {}
