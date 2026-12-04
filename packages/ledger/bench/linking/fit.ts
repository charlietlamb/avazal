import { Effect } from "effect";
import type { Decision } from "../../src/links/cascade";
import {
  fitScorer,
  fitStacker,
  priorStacker,
  priorWeights,
} from "../../src/links/scorer";
import { type HardRunOptions, type HardWorld, runOn } from "./run-hard";

const labelled = (world: HardWorld, decisions: readonly Decision[]) =>
  decisions
    .filter((d) => world.truth.splitOf(d.source) === "dev")
    .map((d) => ({ ...d, label: world.truth.sameItem(d.source, d.target) }));

export const fitOnDev = (world: HardWorld, options: HardRunOptions = {}) =>
  Effect.gen(function* () {
    const first = yield* runOn(world, {
      ...options,
      linker: {
        ...options.linker,
        weights: priorWeights,
        stacker: priorStacker,
      },
    });
    const weights = fitScorer(labelled(world, first.result.decisions));
    const second = yield* runOn(world, {
      ...options,
      linker: { ...options.linker, weights, stacker: priorStacker },
    });
    const judged = labelled(world, second.result.decisions).flatMap((d) =>
      d.judge === undefined
        ? []
        : [{ feature: d.feature, judge: d.judge, label: d.label }]
    );
    const stacker = judged.length >= 20 ? fitStacker(judged) : priorStacker;
    return { weights, stacker, devRows: judged.length };
  });
