import { ChatRejected } from "@avazal/schema/chat/api/chat";
import type {
  AuthRevoked,
  ProviderNotVisible,
  RateLimited,
  Transient,
} from "@avazal/schema/providers/errors";
import { Schema, Struct } from "effect";

export class Rejected extends Schema.TaggedError<Rejected>()(
  "Rejected",
  Struct.omit(ChatRejected.fields, "_tag")
) {}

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
