import { SendBlock } from "@avazal/schema/deliverability";
import { Schema } from "effect";

export class CursorExpired extends Schema.TaggedError<CursorExpired>()(
  "CursorExpired",
  {}
) {}

export class RateLimited extends Schema.TaggedError<RateLimited>()(
  "RateLimited",
  { retryAfter: Schema.DurationFromMillis }
) {}

export class AuthRevoked extends Schema.TaggedError<AuthRevoked>()(
  "AuthRevoked",
  {}
) {}

export class Transient extends Schema.TaggedError<Transient>()("Transient", {
  reason: Schema.String,
}) {}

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
