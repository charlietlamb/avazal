import { Schema } from "effect";

export const HoldStateTag = Schema.Literal(
  "Requested",
  "Held",
  "Failed",
  "Confirmed",
  "Released",
  "Expired"
);
export type HoldStateTag = typeof HoldStateTag.Type;

export const HoldExpiry = Schema.Literal("1d", "3d", "1w");
export type HoldExpiry = typeof HoldExpiry.Type;

export const Hold = Schema.Struct({
  id: Schema.String,
  start: Schema.Date,
  end: Schema.Date,
  label: Schema.String,
  state: HoldStateTag,
  expiresAt: Schema.Date,
});
export type Hold = typeof Hold.Type;
