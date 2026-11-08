import { Capability } from "@avazal/schema/mail/sending/deliverability";
import { Schema } from "effect";

export class DnsLookupFailed extends Schema.TaggedError<DnsLookupFailed>()(
  "DnsLookupFailed",
  { host: Schema.String, reason: Schema.String }
) {}

export class SendingDomainNotFound extends Schema.TaggedError<SendingDomainNotFound>()(
  "SendingDomainNotFound",
  { domain: Schema.String }
) {}

export class PostmasterPermissionMissing extends Schema.TaggedError<PostmasterPermissionMissing>()(
  "PostmasterPermissionMissing",
  { capability: Capability, accountId: Schema.String }
) {}
