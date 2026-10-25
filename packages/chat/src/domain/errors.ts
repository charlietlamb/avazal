import type {
  AuthRevoked,
  RateLimited,
  Transient,
} from "@avazal/google-sync/errors";
import { Schema } from "effect";

export class Rejected extends Schema.TaggedError<Rejected>()("Rejected", {
  reason: Schema.String,
}) {}

export class InvalidSignature extends Schema.TaggedError<InvalidSignature>()(
  "InvalidSignature",
  {}
) {}

export class ProviderUnavailable extends Schema.TaggedError<ProviderUnavailable>()(
  "ProviderUnavailable",
  { provider: Schema.String }
) {}

export class WorkspaceNotFound extends Schema.TaggedError<WorkspaceNotFound>()(
  "WorkspaceNotFound",
  { workspaceId: Schema.String }
) {}

export type ChatProviderError =
  | RateLimited
  | AuthRevoked
  | Transient
  | ProviderUnavailable;
