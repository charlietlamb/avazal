import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { Probability } from "../ai/probability";
import { ObjectRef } from "../refs/object-ref";

export const LinkId = Schema.TemplateLiteral("blnk_", Schema.String)
  .pipe(Schema.brand("LinkId"))
  .annotations({ identifier: "LinkId" });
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
