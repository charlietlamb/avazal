import { Effect } from "effect";
import { type LinkerOptions, runLinker } from "../../src/links/linker";
import { makeHardSet } from "../fixtures/linking/hard-set";
import { type Corpus, type World, worldOf } from "./corpus";
import { evaluate } from "./evaluate";
import type { Split } from "./truth";

export interface HardRunOptions {
  readonly linker?: Omit<LinkerOptions, "members">;
  readonly workItems?: number;
}

export const hardCorpus = (workItems?: number): Corpus => ({
  name: "hard",
  ...makeHardSet(workItems === undefined ? {} : { workItems }),
});

export const hardWorld = (workItems?: number) => worldOf(hardCorpus(workItems));

export type HardWorld = World;

export const runOn = (world: World, options: HardRunOptions = {}) =>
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
