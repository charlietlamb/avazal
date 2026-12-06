import { labels } from "../corpus/corpus";
import { type EvalEvent, kindOf, storyMeta } from "./corpus-view";

export interface Prf {
  readonly f1: number;
  readonly fn?: number;
  readonly fp?: number;
  readonly precision: number;
  readonly recall: number;
  readonly tp?: number;
}

interface Bucket {
  readonly hits: number;
  readonly recall: number;
  readonly total: number;
}

export interface Scores {
  readonly bcubed: Prf;
  readonly crossDoc: Prf;
  readonly pairwise: Prf;
  readonly recallBy: Readonly<Record<string, Readonly<Record<string, Bucket>>>>;
}

export type Predicted = ReadonlyMap<string, readonly string[]>;

const ratio = (part: number, whole: number) => (whole === 0 ? 0 : part / whole);

const f1Of = (precision: number, recall: number) =>
  precision + recall === 0
    ? 0
    : (2 * precision * recall) / (precision + recall);

const prf = (tp: number, fp: number, fn: number): Prf => {
  const precision = ratio(tp, tp + fp);
  const recall = ratio(tp, tp + fn);
  return { tp, fp, fn, precision, recall, f1: f1Of(precision, recall) };
};

const common = (left: readonly string[], right: readonly string[]) =>
  left.filter((value) => right.includes(value)).length;

const tagsOf = (event: EvalEvent): Record<string, readonly string[]> => {
  const label = labels[event.id];
  const story = label?.story ? storyMeta.get(label.story) : undefined;
  return {
    explicitness: label ? [label.explicitness] : [],
    family: label ? [label.family] : [],
    hardness: story?.hardness ?? [],
    source: [event.event.source],
    docKind: [kindOf(event.doc)],
  };
};

const tally = () => {
  const held = new Map<string, Map<string, { hits: number; total: number }>>();
  const add = (event: EvalEvent, hit: boolean) => {
    for (const [dimension, values] of Object.entries(tagsOf(event))) {
      const table = held.get(dimension) ?? new Map();
      held.set(dimension, table);
      for (const value of values) {
        const row = table.get(value) ?? { hits: 0, total: 0 };
        table.set(value, {
          hits: row.hits + (hit ? 1 : 0),
          total: row.total + 1,
        });
      }
    }
  };
  const done = () =>
    Object.fromEntries(
      [...held].map(([dimension, table]) => [
        dimension,
        Object.fromEntries(
          [...table]
            .toSorted(([a], [b]) => a.localeCompare(b))
            .map(([value, { hits, total }]) => [
              value,
              { hits, total, recall: ratio(hits, total) },
            ])
        ),
      ])
    );
  return { add, done };
};

const predOf = (predicted: Predicted, id: string) => predicted.get(id) ?? [id];

interface Counts {
  fn: number;
  fp: number;
  tp: number;
}

const count = (counts: Counts, sharedPred: number, sharedGold: number) => {
  if (sharedPred > 0 && sharedGold > 0) {
    counts.tp += 1;
  } else if (sharedPred > 0) {
    counts.fp += 1;
  } else if (sharedGold > 0) {
    counts.fn += 1;
  }
};

const averages = () => {
  const table = new Map<string, { sum: number; count: number }>();
  const credit = (id: string, value: number) => {
    const row = table.get(id) ?? { sum: 0, count: 0 };
    table.set(id, { sum: row.sum + value, count: row.count + 1 });
  };
  const mean = () =>
    ratio(
      [...table.values()].reduce((sum, row) => sum + row.sum / row.count, 0),
      table.size
    );
  return { credit, mean };
};

const pairsIn = function* (events: readonly EvalEvent[]) {
  for (const [index, left] of events.entries()) {
    for (const right of events.slice(index + 1)) {
      if (right.org === left.org) {
        yield [left, right] as const;
      }
    }
  }
};

export const score = (
  events: readonly EvalEvent[],
  predicted: Predicted
): Scores => {
  const all: Counts = { tp: 0, fp: 0, fn: 0 };
  const cross: Counts = { tp: 0, fp: 0, fn: 0 };
  const buckets = tally();
  const precision = averages();
  const recall = averages();
  for (const event of events) {
    const pred = predOf(predicted, event.id);
    const self = Math.min(pred.length, event.gold.length);
    precision.credit(event.id, self / pred.length);
    recall.credit(event.id, self / event.gold.length);
  }
  for (const [left, right] of pairsIn(events)) {
    const sharedPred = common(
      predOf(predicted, left.id),
      predOf(predicted, right.id)
    );
    const sharedGold = common(left.gold, right.gold);
    const overlap = Math.min(sharedPred, sharedGold);
    count(all, sharedPred, sharedGold);
    if (left.doc !== right.doc) {
      count(cross, sharedPred, sharedGold);
    }
    if (sharedGold > 0 && left.doc !== right.doc) {
      buckets.add(left, sharedPred > 0);
      buckets.add(right, sharedPred > 0);
    }
    for (const id of sharedPred > 0 ? [left.id, right.id] : []) {
      precision.credit(id, overlap / sharedPred);
    }
    for (const id of sharedGold > 0 ? [left.id, right.id] : []) {
      recall.credit(id, overlap / sharedGold);
    }
  }
  const bp = precision.mean();
  const br = recall.mean();
  return {
    pairwise: prf(all.tp, all.fp, all.fn),
    crossDoc: prf(cross.tp, cross.fp, cross.fn),
    bcubed: { precision: bp, recall: br, f1: f1Of(bp, br) },
    recallBy: buckets.done(),
  };
};
