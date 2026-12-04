import { createHash } from "node:crypto";
import { Schema } from "effect";
import { EventId, PersonId, RefTarget, text } from "../event";

export const EdgeTier = Schema.Literal(
  "verified",
  "asserted",
  "extracted",
  "inferred",
  "confirmed",
  "rejected"
);
export type EdgeTier = typeof EdgeTier.Type;

export const LinkTier = Schema.Literal(
  "extracted",
  "inferred",
  "confirmed",
  "rejected"
);
export type LinkTier = typeof LinkTier.Type;

export const LinkRel = Schema.Literal(
  "fixes",
  "refs",
  "mentions",
  "reply_to",
  "child_of",
  "merged_as",
  "ships",
  "contains",
  "from",
  "discusses",
  "implements",
  "part_of",
  "touches",
  "merged_into",
  "same_person"
);
export type LinkRel = typeof LinkRel.Type;

export const LinkMethod = Schema.Literal(
  "closing-word",
  "magic-word",
  "title-key",
  "branch-key",
  "branch",
  "url",
  "key",
  "pr-number",
  "thread",
  "subject-path",
  "sha",
  "session-payload",
  "score",
  "judge",
  "work-cluster",
  "account",
  "verified-email",
  "human"
);
export type LinkMethod = typeof LinkMethod.Type;

export const LinkEvidence = Schema.Struct({
  eventId: Schema.optional(EventId),
  field: Schema.optional(text(64)),
  quote: Schema.optional(text(200)),
  features: Schema.optional(
    Schema.Record({ key: Schema.String, value: Schema.Number })
  ),
  judge: Schema.optional(
    Schema.Struct({ model: text(100), answer: Schema.Number })
  ),
});
export type LinkEvidence = typeof LinkEvidence.Type;

export const LinkAssertion = Schema.Struct({
  op: Schema.Literal("assert", "retract"),
  from: RefTarget,
  to: Schema.Union(RefTarget, PersonId),
  rel: LinkRel,
  tier: LinkTier,
  confidence: Schema.Number.pipe(Schema.between(0, 1)),
  method: LinkMethod,
  linkerVersion: text(40),
  evidence: Schema.Array(LinkEvidence).pipe(Schema.maxItems(20)),
  decidedBy: Schema.optional(PersonId),
});
export type LinkAssertion = typeof LinkAssertion.Type;

export const StoredLink = Schema.Struct({
  ...LinkAssertion.fields,
  seq: Schema.NonNegativeInt,
  key: text(64),
});
export type StoredLink = typeof StoredLink.Type;

export const linkKey = (link: Pick<LinkAssertion, "from" | "to" | "rel">) =>
  createHash("sha256")
    .update(JSON.stringify([link.from, link.to, link.rel]))
    .digest("hex")
    .slice(0, 32);
