import { Schema } from "effect";

export const LinkTier = Schema.Literal(
  "verified",
  "asserted",
  "extracted",
  "auto",
  "inferred",
  "confirmed",
  "rejected"
);
export type LinkTier = typeof LinkTier.Type;

export const LogTier = Schema.Literal(
  "extracted",
  "auto",
  "inferred",
  "confirmed",
  "rejected"
);
export type LogTier = typeof LogTier.Type;

export const IdentityTier = Schema.Literal(
  "verified",
  "inferred",
  "confirmed",
  "rejected"
);
export type IdentityTier = typeof IdentityTier.Type;

export const isHumanTier = (tier: LinkTier | IdentityTier) =>
  tier === "confirmed" || tier === "rejected";

export const isScoredTier = (tier: LinkTier) =>
  tier === "auto" || tier === "inferred";

export const bridgeTiers: ReadonlySet<LinkTier> = new Set([
  "verified",
  "asserted",
  "extracted",
  "confirmed",
]);
