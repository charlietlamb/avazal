import { readFileSync } from "node:fs";
import { arenaTier } from "../arena/tiers";

interface Miss {
  readonly candidate?: {
    readonly abstain: boolean;
    readonly confidence: number;
  };
  readonly rel: string;
  readonly retrieved: boolean;
  readonly title: string;
  readonly to: string;
  readonly visible: boolean;
}

interface FalsePositive {
  readonly evidence: readonly string[];
  readonly focalSameItem: boolean;
  readonly sameWorkItem: boolean;
  readonly target: string;
  readonly title: string;
}

interface Case {
  readonly body: string;
  readonly candidates: readonly {
    readonly live: boolean;
    readonly title: string;
  }[];
  readonly falsePositives: readonly FalsePositive[];
  readonly family: string;
  readonly focal: string;
  readonly gold: readonly { readonly title: string; readonly to: string }[];
  readonly idBearing: boolean;
  readonly misses: readonly Miss[];
  readonly title: string;
  readonly type: string;
}

type Bucket =
  | "a-not-retrieved"
  | "b-judge-no"
  | "c-policy"
  | "d-gold-ambiguous"
  | "e-insufficient-evidence"
  | "f-scorer-artifact";

const UNDERSPECIFIED = new Set(["prior-channel-root", "prior-author-posts"]);
const PASS_BAR = 0.5;

const { world } = arenaTier("L1", "dev");
const decoyKinds = new Map(
  world.set.workItems.flatMap(({ subjects, decoyKind }) =>
    decoyKind ? subjects.map((subject) => [subject, decoyKind] as const) : []
  )
);
const isPull = (type: string) => type.startsWith("github.pull_request");
const regressionPull = (c: Case) =>
  c.family.startsWith("regression") && isPull(c.type);

const missBucket = (c: Case, miss: Miss): Bucket => {
  if (!miss.visible) {
    return "f-scorer-artifact";
  }
  if (regressionPull(c)) {
    return "d-gold-ambiguous";
  }
  if (
    c.candidates.some(
      ({ live, title }) =>
        live &&
        title === miss.title &&
        !c.gold.some((g) => g.title === title && g.to !== miss.to)
    )
  ) {
    return "d-gold-ambiguous";
  }
  if (UNDERSPECIFIED.has(c.family)) {
    return "e-insufficient-evidence";
  }
  if (!(miss.retrieved && miss.candidate)) {
    return "a-not-retrieved";
  }
  return miss.candidate.confidence >= PASS_BAR ? "c-policy" : "b-judge-no";
};

const falsePositiveBucket = (c: Case, fp: FalsePositive): Bucket => {
  if (
    fp.sameWorkItem ||
    fp.focalSameItem ||
    regressionPull(c) ||
    decoyKinds.get(c.focal) === "closed-unmerged" ||
    c.gold.some(({ title }) => title === fp.title)
  ) {
    return "d-gold-ambiguous";
  }
  return fp.evidence.includes("judge:none") ? "c-policy" : "b-judge-no";
};

const files = process.argv.slice(2);
const short = (subject: string) => subject.split("/").slice(-2).join("/");
const report = files.map((file) => {
  const cases = JSON.parse(readFileSync(file, "utf8")) as Case[];
  const items = cases.flatMap((c) => [
    ...c.misses.map((miss) => ({
      kind: "miss" as const,
      bucket: missBucket(c, miss),
      idBearing: c.idBearing,
      family: c.family,
      focal: `${short(c.focal)}: ${(c.body || c.title).slice(0, 110)}`,
      target: `${short(miss.to)} (${miss.title.slice(0, 60)})`,
    })),
    ...c.falsePositives.map((fp) => ({
      kind: "fp" as const,
      bucket: falsePositiveBucket(c, fp),
      idBearing: c.idBearing,
      family: c.family,
      focal: `${short(c.focal)}: ${(c.body || c.title).slice(0, 110)}`,
      target: `${short(fp.target)} (${fp.title.slice(0, 60)})`,
    })),
  ]);
  const counts = Object.fromEntries(
    [...Map.groupBy(items, ({ kind, bucket }) => `${kind}:${bucket}`)].map(
      ([key, group]) => [key, group.length]
    )
  );
  return { file, total: items.length, counts, items };
});
process.stdout.write(`${JSON.stringify(report, null, 1)}\n`);
