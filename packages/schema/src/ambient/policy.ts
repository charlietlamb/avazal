import { Schema } from "effect";
import { Probability } from "../ai/probability";
import { AMBIENT_POLICY_VERSION } from "./classification";

export const AmbientThresholds = Schema.Struct({
  asksAction: Probability,
  incident: Probability,
  about: Probability,
  type: Probability,
  link: Probability,
  developmentMatch: Probability,
});
export type AmbientThresholds = typeof AmbientThresholds.Type;

export const AmbientPolicy = Schema.Struct({
  version: Schema.Int,
  thresholds: AmbientThresholds,
});
export type AmbientPolicy = typeof AmbientPolicy.Type;

export const DEFAULT_AMBIENT_POLICY: AmbientPolicy = Schema.decodeSync(
  AmbientPolicy
)({
  version: AMBIENT_POLICY_VERSION,
  thresholds: {
    asksAction: 0.75,
    incident: 0.9,
    about: 0.8,
    type: 0.6,
    link: 0.9,
    developmentMatch: 0.9,
  },
});
