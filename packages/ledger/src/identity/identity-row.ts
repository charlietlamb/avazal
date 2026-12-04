import { Schema } from "effect";
import { LinkOp } from "../schema/link";
import { IdentityTier } from "../schema/tier";
import { Nullable } from "../store/event-columns";

export const IdentityRow = Schema.Struct({
  seq: Schema.NumberFromString,
  actor: Schema.String,
  personId: Schema.String,
  op: LinkOp,
  tier: IdentityTier,
  confidence: Schema.Number,
  method: Schema.String,
  decidedBy: Nullable(Schema.String),
});
export type IdentityRow = typeof IdentityRow.Type;
