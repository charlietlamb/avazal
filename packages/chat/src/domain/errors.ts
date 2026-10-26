import type {
  AuthRevoked,
  RateLimited,
  Transient,
} from "@avazal/google-sync/errors";
import { ChatWriteOutcome } from "@avazal/schema/chat-api";
import { Schema } from "effect";

export class Rejected extends Schema.TaggedError<Rejected>()("Rejected", {
  reason: Schema.String,
  outcome: Schema.optional(ChatWriteOutcome),
  reconnect: Schema.optional(Schema.Boolean),
}) {}

export class OutcomeUnknown extends Schema.TaggedError<OutcomeUnknown>()(
  "OutcomeUnknown",
  { reason: Schema.String }
) {}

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

export type ChatWriteError = ChatProviderError | Rejected | OutcomeUnknown;
