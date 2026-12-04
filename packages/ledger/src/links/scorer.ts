import { createHash } from "node:crypto";
import { type FeatureName, type Features, featureNames } from "./features";

export type ScorerWeights = Readonly<Record<FeatureName, number>>;
export type StackerWeights = readonly [
  feature: number,
  judge: number,
  bias: number,
];

const sigmoid = (value: number) => 1 / (1 + Math.exp(-value));
const logit = (p: number) => {
  const clamped = Math.min(1 - 1e-4, Math.max(1e-4, p));
  return Math.log(clamped / (1 - clamped));
};

export const priorWeights: ScorerWeights = {
  bias: -4,
  titleCover: 3,
  bodyCover: 1.5,
  top: 1,
  margin: 2,
  number: 3,
  numberAmbiguity: -1.5,
  numberInFile: 0.5,
  explicit: 3,
  hedged: -3,
  question: -0.5,
  gap: -1,
  after: -1.5,
  closedBefore: -1,
  sharedPeople: 1,
  author: 1,
  ticket: 0,
  fromPr: 0,
  semantic: 2,
  semanticMargin: 6,
};

export const priorStacker: StackerWeights = [0.5, 0.5, 0];

export const scoreOf = (weights: ScorerWeights, features: Features) =>
  sigmoid(
    featureNames.reduce((sum, name) => sum + weights[name] * features[name], 0)
  );

export const stackOf = (
  weights: StackerWeights,
  feature: number,
  judge: number
) =>
  sigmoid(weights[0] * logit(feature) + weights[1] * logit(judge) + weights[2]);

interface Row {
  readonly x: readonly number[];
  readonly y: number;
}

const fit = (
  rows: readonly Row[],
  width: number,
  epochs = 600,
  rate = 0.5,
  l2 = 1e-3
) => {
  const w = Array.from({ length: width }, () => 0);
  for (let epoch = 0; epoch < epochs && rows.length > 0; epoch++) {
    const grad = Array.from({ length: width }, () => 0);
    for (const { x, y } of rows) {
      const error =
        sigmoid(x.reduce((sum, value, i) => sum + value * (w[i] ?? 0), 0)) - y;
      for (let i = 0; i < width; i++) {
        grad[i] = (grad[i] ?? 0) + error * (x[i] ?? 0);
      }
    }
    for (let i = 0; i < width; i++) {
      w[i] =
        (w[i] ?? 0) - rate * ((grad[i] ?? 0) / rows.length + l2 * (w[i] ?? 0));
    }
  }
  return w;
};

export const fitScorer = (
  rows: readonly { readonly features: Features; readonly label: boolean }[]
): ScorerWeights => {
  const w = fit(
    rows.map(({ features, label }) => ({
      x: featureNames.map((name) => features[name]),
      y: Number(label),
    })),
    featureNames.length
  );
  return Object.fromEntries(
    featureNames.map((name, i) => [name, w[i] ?? 0])
  ) as ScorerWeights;
};

export const fitStacker = (
  rows: readonly {
    readonly feature: number;
    readonly judge: number;
    readonly label: boolean;
  }[]
): StackerWeights => {
  const [a = 0, b = 0, c = 0] = fit(
    rows.map(({ feature, judge, label }) => ({
      x: [logit(feature), logit(judge), 1],
      y: Number(label),
    })),
    3,
    2000,
    0.1
  );
  return [a, b, c];
};

export const weightsHash = (weights: ScorerWeights, stacker: StackerWeights) =>
  createHash("sha256")
    .update(JSON.stringify([weights, stacker]))
    .digest("hex")
    .slice(0, 8);
