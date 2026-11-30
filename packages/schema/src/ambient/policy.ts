import { Schema } from "effect";
import { Probability } from "../ai/probability";
import { AMBIENT_POLICY_VERSION, MessageType } from "./classification";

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
    asksAction: 0.75,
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

export const NEAR_MISS_FLOOR = 0.6;

const LevelBar = Probability.pipe(Schema.greaterThan(0.5));

export const SensitivityLevel = Schema.Struct({
  precision: LevelBar,
  type: Schema.Record({ key: MessageType, value: LevelBar }),
  about: LevelBar,
});
export type SensitivityLevel = typeof SensitivityLevel.Type;

const barsOf = (level: SensitivityLevel) => [
  level.precision,
  level.about,
  ...MessageType.literals.map((type) => level.type[type]),
];

const noLooser = (tight: SensitivityLevel, loose: SensitivityLevel) => {
  const floor = barsOf(loose);
  return barsOf(tight).every((bar, index) => bar >= (floor[index] ?? 1));
};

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
    strict: {
      precision: 0.98,
      type: {
        bug: 0.97,
        question: 0.97,
        request: 0.97,
        feature_request: 0.97,
        other: 0.97,
      },
      about: 0.98,
    },
    standard: {
      precision: 0.95,
      type: {
        bug: 0.9,
        question: 0.9,
        request: 0.9,
        feature_request: 0.9,
        other: 0.9,
      },
      about: 0.95,
    },
    relaxed: {
      precision: 0.9,
      type: {
        bug: 0.8,
        question: 0.8,
        request: 0.8,
        feature_request: 0.8,
        other: 0.8,
      },
      about: 0.9,
    },
  });
