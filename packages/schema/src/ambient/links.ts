import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { Probability } from "../ai/probability";
import { PrefixedId } from "../ids/prefixed-id";
import { ObjectRef } from "../refs/object-ref";

export const LinkId = PrefixedId(
  "blnk_",
  "LinkId",
  "Link from a message to what it is about"
);
export type LinkId = typeof LinkId.Type;

export const LinkKind = Schema.Literal(
  "about",
  "duplicate",
  "answers",
  "waiting_on"
).annotations({
  identifier: "LinkKind",
  description:
    "about: the message is about the target. duplicate: the same problem as the first report. answers: a reply to the request. waiting_on: someone waits on the target.",
});
export type LinkKind = typeof LinkKind.Type;

export const LinkBasis = Schema.Literal(
  "url",
  "issue_key",
  "quote",
  "reply",
  "task",
  "sender_subject",
  "model",
  "agent"
);
export type LinkBasis = typeof LinkBasis.Type;

export const Link = Schema.Struct({
  id: LinkId,
  from: ObjectRef,
  to: ObjectRef,
  kind: LinkKind,
  basis: LinkBasis,
  confidence: Schema.optional(Probability),
  undoneAt: Schema.optional(Schema.Date),
});
export type Link = typeof Link.Type;

export class LinkNotFound extends Schema.TaggedError<LinkNotFound>()(
  "LinkNotFound",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 404 })
) {}
