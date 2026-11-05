import { ChatWriteOutcome } from "@avazal/schema/chat-api";
import { ConnectRecovery } from "@avazal/schema/chat-connect";
import { OperationId } from "@avazal/schema/chat-operation-result";
import type {
  AuthRevoked,
  RateLimited,
  Transient,
} from "@avazal/schema/provider-errors";
import { Schema } from "effect";

export class Rejected extends Schema.TaggedError<Rejected>()("Rejected", {
  reason: Schema.String,
  outcome: Schema.optional(ChatWriteOutcome),
  reconciliationId: Schema.optional(OperationId),
  reconnect: Schema.optional(Schema.Boolean),
  recovery: Schema.optional(ConnectRecovery),
}) {}

export class FileUnreachable extends Schema.TaggedError<FileUnreachable>()(
  "FileUnreachable",
  { retryAfter: Schema.DurationFromMillis }
) {}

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
