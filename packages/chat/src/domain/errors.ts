import { ChatWriteOutcome } from "@avazal/schema/chat/api/chat";
import { ConnectRecovery } from "@avazal/schema/chat/connections/connect";
import { OperationId } from "@avazal/schema/chat/operations/operation-result";
import type {
  AuthRevoked,
  ProviderNotVisible,
  RateLimited,
  Transient,
} from "@avazal/schema/providers/errors";
import { Schema } from "effect";

export class Rejected extends Schema.TaggedError<Rejected>()("Rejected", {
  reason: Schema.String,
  outcome: Schema.optional(ChatWriteOutcome),
  reconciliationId: Schema.optional(OperationId),
  reconnect: Schema.optional(Schema.Boolean),
  retryAfterSeconds: Schema.optional(Schema.NonNegative.pipe(Schema.finite())),
  recovery: Schema.optional(ConnectRecovery),
  code: Schema.optional(Schema.String),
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

export type ChatWriteError =
  | ChatProviderError
  | ProviderNotVisible
  | Rejected
  | OutcomeUnknown;
