import { Schema } from "effect";
import { ActorKey } from "./envelope";
import { PersonId } from "./ids";
import { Confidence, decidedByHumansOnly, LinkMethod, LinkOp } from "./link";
import { IdentityTier } from "./tier";

export const IdentityAssertion = Schema.Struct({
  actor: ActorKey,
  personId: PersonId,
  op: LinkOp,
  tier: IdentityTier,
  confidence: Confidence,
  method: LinkMethod,
  decidedBy: Schema.optional(PersonId),
}).pipe(Schema.filter(decidedByHumansOnly));
export type IdentityAssertion = typeof IdentityAssertion.Type;

export const PersonMatch = Schema.Struct({
  personId: PersonId,
  tier: IdentityTier,
  confidence: Confidence,
});
export type PersonMatch = typeof PersonMatch.Type;
