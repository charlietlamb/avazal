import type { Corpus } from "./corpus";
import { hardCorpus } from "./run-hard";

const loaders: Readonly<Record<string, () => Promise<Corpus>>> = {
  hard: async () => hardCorpus(400),
  synthetic: async () =>
    (await import("./corpora/synthetic/corpus")).syntheticCorpus(),
  confirm: async () =>
    (await import("./corpora/synthetic/corpus")).syntheticCorpus({
      splits: ["dev", "confirm"],
      name: "confirm",
    }),
  avazal: async () => (await import("./corpora/avazal/corpus")).avazalCorpus(),
};

export const corpusNamed = (name: string) => {
  const load = loaders[name];
  if (!load) {
    throw new Error(`unknown corpus ${name}`);
  }
  return load();
};
