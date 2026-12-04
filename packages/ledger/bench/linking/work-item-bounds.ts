import { ratio } from "./tally";
import { precisionLower95 } from "./work-item-score";

export interface OmittedWorkItems {
  readonly count: number;
  readonly possible: ReadonlySet<string>;
}

const range = (min: number, max: number) => ({ min, max });

export const workItemBounds = (
  knownCorrect: ReadonlySet<string>,
  errors: number,
  labelled: number,
  omitted: readonly OmittedWorkItems[]
) => {
  const possibleNew = new Set<string>();
  let minNew = 0;
  let maxNew = 0;
  let sharedCapacity = 0;
  let greatestClassMin = 0;
  for (const { count, possible } of omitted) {
    if (count === 0) {
      continue;
    }
    const newKeys = [...possible].filter((key) => !knownCorrect.has(key));
    const classMin = Math.max(0, count - (possible.size - newKeys.length));
    minNew += classMin;
    greatestClassMin = Math.max(greatestClassMin, classMin);
    maxNew += Math.min(count, newKeys.length);
    for (const key of newKeys) {
      sharedCapacity += Number(possibleNew.has(key));
      possibleNew.add(key);
    }
  }
  const min =
    knownCorrect.size + Math.max(greatestClassMin, minNew - sharedCapacity);
  const max = knownCorrect.size + Math.min(possibleNew.size, maxNew);
  return {
    correct: range(min, max),
    predicted: range(min + errors, max + errors),
    labelled,
    errors,
    precision: { min: ratio(min, min + errors), max: ratio(max, max + errors) },
    precisionLower95: {
      min: precisionLower95(min, min + errors),
      max: precisionLower95(max, max + errors),
    },
    recall: { min: ratio(min, labelled), max: ratio(max, labelled) },
  };
};
