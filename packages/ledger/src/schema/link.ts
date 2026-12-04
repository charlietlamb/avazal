import { Schema } from "effect";
import { RefTarget } from "./envelope";
import { EventId, PersonId } from "./ids";
import { Rel } from "./relation";
import { Text } from "./text";
import { type IdentityTier, isHumanTier, LinkTier, LogTier } from "./tier";

export const LinkKey = Schema.String.pipe(Schema.pattern(/^[0-9a-f]{32}$/));
export type LinkKey = typeof LinkKey.Type;

export const LinkOp = Schema.Literal("assert", "retract");
export type LinkOp = typeof LinkOp.Type;

export const LinkMethod = Text(40).pipe(Schema.pattern(/^[a-z][a-z0-9-]*$/));

export const LinkerVersion = Text(40).pipe(
  Schema.pattern(/^[a-z0-9][a-z0-9._-]*$/)
);

export const Confidence = Schema.Number.pipe(Schema.between(0, 1));

const Offset = Schema.Int.pipe(Schema.nonNegative());

export const MAX_QUOTE = 200;

export const QuoteSpan = Schema.Struct({ start: Offset, end: Offset }).pipe(
  Schema.filter(
    ({ start, end }) =>
      (end > start && end - start <= MAX_QUOTE) ||
      `A quote spans 1 to ${MAX_QUOTE} characters`
  )
);

export const EvidenceField = Schema.Literal("title", "text");
export type EvidenceField = typeof EvidenceField.Type;

export const LinkEvidence = Schema.Struct({
  eventId: EventId,
  field: Schema.optional(EvidenceField),
  span: Schema.optional(QuoteSpan),
});
export type LinkEvidence = typeof LinkEvidence.Type;

export const decidedByHumansOnly = <
  A extends {
    readonly tier: LogTier | IdentityTier;
    readonly decidedBy?: PersonId;
  },
>(
  assertion: A
) =>
  isHumanTier(assertion.tier) === (assertion.decidedBy !== undefined) ||
  "Only confirmed and rejected rows carry decidedBy, and they always do";

export const LinkAssertion = Schema.Struct({
  from: RefTarget,
  to: RefTarget,
  rel: Rel,
  op: LinkOp,
  tier: LogTier,
  confidence: Confidence,
  method: LinkMethod,
  linkerVersion: LinkerVersion,
  evidence: Schema.Array(LinkEvidence).pipe(Schema.maxItems(20)),
  decidedBy: Schema.optional(PersonId),
}).pipe(Schema.filter(decidedByHumansOnly));
export type LinkAssertion = typeof LinkAssertion.Type;

export const Link = Schema.Struct({
  from: RefTarget,
  to: RefTarget,
  rel: Rel,
  tier: LinkTier,
  basis: Text(96),
  confidence: Schema.optional(Confidence),
});
export type Link = typeof Link.Type;
