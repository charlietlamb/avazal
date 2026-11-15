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

export class MailboxWithoutOrganization extends Schema.TaggedError<MailboxWithoutOrganization>()(
  "MailboxWithoutOrganization",
  {}
) {}

export class WrongGoogleAccount extends Schema.TaggedError<WrongGoogleAccount>()(
  "WrongGoogleAccount",
  {}
) {}
