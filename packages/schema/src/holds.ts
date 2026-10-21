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
