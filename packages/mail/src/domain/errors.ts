import type {
  AuthRevoked,
  RateLimited,
  Transient,
} from "@avazal/google-sync/errors";
import { SendBlock } from "@avazal/schema/deliverability";
import { Schema } from "effect";

export class CursorExpired extends Schema.TaggedError<CursorExpired>()(
  "CursorExpired",
  {}
) {}

export class Rejected extends Schema.TaggedError<Rejected>()("Rejected", {
  reason: Schema.String,
}) {}

export class ProviderUnavailable extends Schema.TaggedError<ProviderUnavailable>()(
  "ProviderUnavailable",
  { provider: Schema.String }
) {}

export type ProviderError =
  | CursorExpired
  | RateLimited
  | AuthRevoked
  | Transient
  | ProviderUnavailable;

export class MailboxWithoutOrganization extends Schema.TaggedError<MailboxWithoutOrganization>()(
  "MailboxWithoutOrganization",
  {}
) {}

export class WrongGoogleAccount extends Schema.TaggedError<WrongGoogleAccount>()(
  "WrongGoogleAccount",
  {}
) {}

export class SendRefused extends Schema.TaggedError<SendRefused>()(
  "SendRefused",
  { block: SendBlock }
) {}

export class SendUnconfirmed extends Schema.TaggedError<SendUnconfirmed>()(
  "SendUnconfirmed",
  { blocks: Schema.Array(SendBlock) }
) {}
