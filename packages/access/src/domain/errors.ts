import { GrantId } from "@avazal/schema/access/ids";
import { GuardedKind } from "@avazal/schema/access/object-ref";
import { Schema } from "effect";

export class NotVisible extends Schema.TaggedError<NotVisible>()("NotVisible", {
  kind: GuardedKind,
}) {}

export class InvalidGrantee extends Schema.TaggedError<InvalidGrantee>()(
  "InvalidGrantee",
  {}
) {}

export class GrantNotFound extends Schema.TaggedError<GrantNotFound>()(
  "GrantNotFound",
  { grantId: GrantId }
) {}

export class GrantLimit extends Schema.TaggedError<GrantLimit>()(
  "GrantLimit",
  {}
) {}
