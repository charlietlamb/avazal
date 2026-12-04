import { syntheticCorpus } from "../corpora/synthetic/corpus";
import type { Corpus } from "../corpus";
import { requireConfirmOptIn } from "./opt-in";
import { addRefs } from "./refs";

export const GENERATOR_VERSION = "sealed-v2";

export const buildConfirm = (): Corpus => {
  requireConfirmOptIn("the sealed confirm split");
  return syntheticCorpus({
    splits: ["sealed"],
    name: "confirm",
    extend: addRefs,
  });
};
