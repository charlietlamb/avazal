import { Effect } from "effect";
import { type LinkerOptions, runLinker } from "../../src/links/linker";
import { makeHardSet } from "../fixtures/linking/hard-set";
import { evaluate } from "./evaluate";
import { toLinkInputs } from "./link-inputs";
import { type Split, truthOf } from "./truth";

export interface HardRunOptions {
  readonly linker?: Omit<LinkerOptions, "members">;
  readonly workItems?: number;
}

export const hardWorld = (workItems?: number) => {
  const set = makeHardSet(workItems === undefined ? {} : { workItems });
  const { inputs, byKey } = toLinkInputs(set.events);
  return { set, inputs, truth: truthOf(set, byKey) };
};

export type HardWorld = ReturnType<typeof hardWorld>;

export const runOn = (world: HardWorld, options: HardRunOptions = {}) =>
  Effect.gen(function* () {
    const started = performance.now();
    const result = yield* runLinker(world.inputs, {
      ...options.linker,
      members: world.set.people,
    });
    const ms = performance.now() - started;
    const score = (split?: Split) =>
      evaluate(result, world.inputs, world.truth, world.set.people, split);
    return { result, ms, score };
  });
