import { Effect } from "effect";
import type { Decision } from "../../src/links/cascade";
import {
  fitScorer,
  fitStacker,
  priorStacker,
  priorWeights,
} from "../../src/links/scorer";
import { type HardRunOptions, type HardWorld, runOn } from "./run-hard";
import type { Truth } from "./truth";

export const devLabels = <
  D extends Pick<Decision, "rel" | "source" | "target">,
>(
  truth: Truth,
  decisions: readonly D[]
) =>
  decisions
    .filter((d) => truth.splitOf(d.source) === "dev")
    .map((d) => ({ ...d, label: truth.edge(d.source, d.rel, d.target) }));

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
    const weights = fitScorer(devLabels(world.truth, first.result.decisions));
    const second = yield* runOn(world, {
      ...options,
      linker: { ...options.linker, weights, stacker: priorStacker },
    });
    const judged = devLabels(world.truth, second.result.decisions).flatMap(
      (d) =>
        d.judge === undefined
          ? []
          : [{ feature: d.feature, judge: d.judge, label: d.label }]
    );
    const stacker = judged.length >= 20 ? fitStacker(judged) : priorStacker;
    return { weights, stacker, devRows: judged.length };
  });
