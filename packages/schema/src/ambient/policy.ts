import { ASKS_THRESHOLD } from "@avazal/asks/ask-questions";
import { Schema } from "effect";
import { Probability } from "../ai/probability";
import { AMBIENT_POLICY_VERSION } from "./classification";

export const AmbientThresholds = Schema.Struct({
  asksAction: Probability,
  incident: Probability,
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
    asksAction: ASKS_THRESHOLD,
    incident: 0.9,
    type: 0.6,
    link: 0.9,
    developmentMatch: 0.9,
  },
});

export const TriggerSensitivity = Schema.Literal(
  "strict",
  "standard",
  "relaxed"
);
export type TriggerSensitivity = typeof TriggerSensitivity.Type;

export const DEFAULT_SENSITIVITY: TriggerSensitivity = "standard";

const EVEN_CHANCE = 0.5;

export const NEAR_MISS_FLOOR = EVEN_CHANCE;

const LevelBar = Probability.pipe(Schema.greaterThan(EVEN_CHANCE));

export const SensitivityLevel = Schema.Struct({
  precision: LevelBar,
  type: LevelBar,
  about: LevelBar,
});
export type SensitivityLevel = typeof SensitivityLevel.Type;

const noLooser = (tight: SensitivityLevel, loose: SensitivityLevel) =>
  tight.precision >= loose.precision &&
  tight.type >= loose.type &&
  tight.about >= loose.about;

export const SensitivityTable = Schema.Record({
  key: TriggerSensitivity,
  value: SensitivityLevel,
}).pipe(
  Schema.filter(
    ({ strict, standard, relaxed }) =>
      (noLooser(strict, standard) && noLooser(standard, relaxed)) ||
      "Each sensitivity level must be at least as strict as the next."
  )
);

export const TRIGGER_SENSITIVITY: typeof SensitivityTable.Type =
  Schema.decodeSync(SensitivityTable)({
    strict: { precision: 0.98, type: 0.74, about: 0.97 },
    standard: { precision: 0.95, type: 0.51, about: 0.86 },
    relaxed: { precision: 0.9, type: 0.51, about: 0.63 },
  });
