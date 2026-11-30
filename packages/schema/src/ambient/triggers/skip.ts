import { Option, Schema } from "effect";
import { type AdmitRefusal, Fired } from "./fired";
import { TriggerId } from "./trigger-id";

export const SkipReason = Schema.Literal(
  "no_owner",
  "not_admin",
  "unreadable",
  "feature_off",
  "key_broken",
  "daily_limit",
  "agent_rejected",
  "overlap"
);
export type SkipReason = typeof SkipReason.Type;

export const TriggerSkip = Schema.Struct({
  id: Schema.String,
  triggerId: TriggerId,
  reason: SkipReason,
  fired: Fired,
  at: Schema.Date,
});
export type TriggerSkip = typeof TriggerSkip.Type;

const REFUSALS: Readonly<Partial<Record<AdmitRefusal["_tag"], SkipReason>>> = {
  NoOwner: "no_owner",
  NotAdmin: "not_admin",
  Unreadable: "unreadable",
  FeatureOff: "feature_off",
  KeyBroken: "key_broken",
};

export const skipReasonOf = (refusal: AdmitRefusal) =>
  Option.fromNullable(REFUSALS[refusal._tag]);
