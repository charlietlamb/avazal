import { GuardedKind } from "@avazal/schema/access/object-ref";
import { Schema } from "effect";

export class NotVisible extends Schema.TaggedError<NotVisible>()("NotVisible", {
  kind: GuardedKind,
}) {}

export class InvalidGrantee extends Schema.TaggedError<InvalidGrantee>()(
  "InvalidGrantee",
  {}
) {}
