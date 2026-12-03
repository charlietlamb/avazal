import { Schema } from "effect";
import { ExternalId } from "../../chat/ids";
import { MessageRef } from "../classification";
import { TriggerSensitivity } from "../policy";
import { TriggerConditions } from "./trigger";
import { TriggerId } from "./trigger-id";

export const PAST_MATCH_DAYS = 14;
export const MAX_PAST_MATCHES = 50;

export const PastMatchesQuery = Schema.Struct({
  triggerId: Schema.optional(TriggerId),
  when: TriggerConditions,
  fitsPrompt: Schema.optionalWith(Schema.Boolean, { default: () => false }),
  sensitivity: Schema.optional(TriggerSensitivity),
});
export type PastMatchesQuery = typeof PastMatchesQuery.Type;

export const PastMatch = Schema.Struct({
  message: MessageRef,
  excerpt: Schema.String,
  senderId: Schema.NullOr(ExternalId),
  at: Schema.Date,
});
export type PastMatch = typeof PastMatch.Type;

export const PastMatchLevels = Schema.Struct({
  strict: Schema.NonNegativeInt,
  standard: Schema.NonNegativeInt,
  relaxed: Schema.NonNegativeInt,
  unscored: Schema.NonNegativeInt,
});
export type PastMatchLevels = typeof PastMatchLevels.Type;

export const TriggerMiss = Schema.Struct({ message: MessageRef });
export type TriggerMiss = typeof TriggerMiss.Type;
