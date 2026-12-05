import { dirname, resolve } from "node:path";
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
const PRIVATE_CORPUS_NAME = /^autumn-[0-9a-f]{12}$/u;

export const corpusNamed = (name: string) => {
  const load = loaders[name];
  if (!load) {
    throw new Error(`unknown corpus ${name}`);
  }
  return load();
};

export interface RunOutputs {
  readonly dir: string;
  readonly freeze: string | undefined;
  readonly gatedLog: string;
  readonly judgeCache: string;
  readonly private: boolean;
  readonly spend: string | undefined;
}

const PUBLIC_RESULTS = "bench/linking/results";
export const JEV_CACHE = "bench/linking/.jev-cache";

export const runOutputs = (selector: string, freeze = ""): RunOutputs => {
  const dir = privateResults[selector];
  if (dir === undefined) {
    return {
      private: false,
      dir: PUBLIC_RESULTS,
      judgeCache: `${JEV_CACHE}/${selector === "confirm-spent" ? "synthetic" : selector}.jsonl`,
      gatedLog: `${PUBLIC_RESULTS}/gated-runs.jsonl`,
      spend: `${PUBLIC_RESULTS}/jev-spend.json`,
      freeze: freeze === "" ? undefined : freeze,
    };
  }
  if (freeze !== "" && resolve(dirname(freeze)) !== resolve(dir)) {
    throw new Error(
      `${selector} is a private corpus: --freeze must write inside ${dir}`
    );
  }
  return {
    private: true,
    dir,
    judgeCache: `${dir}/jev-cache.jsonl`,
    gatedLog: `${dir}/gated-runs.jsonl`,
    spend: undefined,
    freeze: freeze === "" ? undefined : freeze,
  };
};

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
    PRIVATE_CORPUS_NAME.test(optIn) &&
    (corpusName === undefined || optIn === corpusName);
  if (!opted) {
    throw new Error(
      `${selector} is a private corpus: only --judge fake runs on it. Charlie alone opts one export in by setting ${LIVE_JUDGE_OPT_IN} to its corpus name.`
    );
  }
};
