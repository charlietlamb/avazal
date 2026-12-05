import { syntheticCorpus } from "../corpora/synthetic/corpus";
import type { Corpus } from "../corpus";
import { addRefs } from "./refs";

export const GENERATOR_VERSION = "sealed-v2";

export const buildConfirm = (): Corpus =>
  syntheticCorpus({ splits: ["sealed"], name: "confirm", extend: addRefs });
