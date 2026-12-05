import type { Corpus } from "./corpus";
import { hardCorpus } from "./run-hard";

const loaders: Readonly<Record<string, () => Promise<Corpus>>> = {
  hard: async () => hardCorpus(400),
  synthetic: async () =>
    (await import("./corpora/synthetic/corpus")).syntheticCorpus(),
  "confirm-spent": async () =>
    (await import("./corpora/synthetic/corpus")).syntheticCorpus({
      splits: ["confirm"],
      name: "confirm",
    }),
  avazal: async () => (await import("./corpora/avazal/corpus")).avazalCorpus(),
  autumn: async () => (await import("./corpora/autumn/corpus")).autumnCorpus(),
};

const privateResults: Readonly<Record<string, string>> = {
  autumn: "bench/linking/corpora/autumn/.private",
};

const LIVE_JUDGE_OPT_IN = "AUTUMN_LIVE_JUDGE";

export const corpusNamed = (name: string) => {
  const load = loaders[name];
  if (!load) {
    throw new Error(`unknown corpus ${name}`);
  }
  return load();
};

export const privateResultsDir = (selector: string) => privateResults[selector];

export const refuseLiveJudge = (
  selector: string,
  judge: string,
  corpusName?: string,
  optIn = process.env[LIVE_JUDGE_OPT_IN]
) => {
  if (privateResults[selector] === undefined || judge === "fake") {
    return;
  }
  const opted =
    optIn !== undefined &&
    optIn !== "" &&
    (corpusName === undefined || optIn === corpusName);
  if (!opted) {
    throw new Error(
      `${selector} is a private corpus: only --judge fake runs on it. Charlie alone opts one export in by setting ${LIVE_JUDGE_OPT_IN} to its corpus name.`
    );
  }
};
