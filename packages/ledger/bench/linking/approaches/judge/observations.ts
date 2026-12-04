import { Effect } from "effect";
import { type JudgeDecision, JudgeError } from "../../../../src/links/judge";
import type { LinkRel } from "../../../../src/links/link";
import {
  type Level,
  levels,
  type pack,
  type Variant,
} from "./packed-questions";
import { checks, none, relationCriteria } from "./prompts";

export interface Observation {
  readonly confidence: number;
  readonly eligible: boolean;
  readonly features: readonly number[];
  readonly level: Level;
  readonly relation: LinkRel;
  readonly target: string;
}

const relationOptions = [
  ...(Object.keys(relationCriteria) as (keyof typeof relationCriteria)[]),
  none,
] as const;

const valid = (value: unknown): value is number =>
  typeof value === "number" && value >= 0 && value <= 1;

const uniqueBest = (values: readonly number[], index: number) =>
  values.some(
    (value, i) =>
      i === index && values.every((other, j) => j === i || value > other)
  );

interface Choice {
  readonly options: readonly string[];
  readonly pick?: number;
  readonly stem: string;
}

const choiceOf = (
  variant: Variant,
  level: Level,
  keys: readonly string[],
  index: number,
  key: string
): Choice | undefined => {
  if (variant === "listwise") {
    return { options: [...keys, none], stem: `pick_${level}`, pick: index };
  }
  if (variant === "relation-card" && level === "exact") {
    return { options: relationOptions, stem: `${key}_relation` };
  }
};

const choiceScore = (
  choice: Choice | undefined,
  answers: JudgeDecision["answers"]
) => {
  if (!choice) {
    return { eligible: true };
  }
  const values = choice.options.map(
    (option) => answers[`${choice.stem}/${option}`]
  );
  if (!values.every(valid)) {
    return;
  }
  const pick = choice.pick ?? values.indexOf(Math.max(...values));
  return {
    eligible: choice.options[pick] !== none && uniqueBest(values, pick),
    option: choice.pick === undefined ? relationOptions[pick] : undefined,
    confidence: values[pick],
  };
};

const scoreOf = (
  {
    key,
    level,
    choice,
    variant,
  }: {
    key: string;
    level: Level;
    choice: Choice | undefined;
    variant: Variant;
  },
  responses: readonly JudgeDecision[]
) => {
  const answers = responses[0]?.answers ?? {};
  const primary =
    variant === "listwise"
      ? [answers[`support_${level}`]]
      : responses.map((response) => response.answers[`${key}_${level}`]);
  const components =
    variant === "decomposed"
      ? Object.keys(checks).map((name) => answers[`${key}_${name}`])
      : [];
  const picked = choiceScore(choice, answers);
  if (
    !(
      picked &&
      primary.length > 0 &&
      primary.every(valid) &&
      components.every(valid)
    )
  ) {
    return;
  }
  const mean = primary.reduce((sum, p) => sum + p, 0) / primary.length;
  return {
    relation: picked.option === none ? undefined : picked.option,
    eligible: picked.eligible && (variant !== "listwise" || mean >= 0.7),
    confidence: Math.min(mean, picked.confidence ?? 1),
    features: [...primary, ...components],
  };
};

export const observationsOf = (
  { keys, subjects, relation }: ReturnType<typeof pack>,
  responses: readonly JudgeDecision[],
  variant: Variant
) =>
  Effect.gen(function* () {
    const observations: Observation[] = [];
    for (const [index, key] of keys.entries()) {
      for (const level of levels) {
        const target = subjects[index];
        const scored = scoreOf(
          {
            key,
            level,
            variant,
            choice: choiceOf(variant, level, keys, index, key),
          },
          responses
        );
        if (!(target && scored)) {
          return yield* new JudgeError({
            reason: "judge returned incomplete or invalid probabilities",
          });
        }
        observations.push({
          ...scored,
          level,
          target,
          relation: scored.relation ?? relation,
        });
      }
    }
    return observations;
  });
