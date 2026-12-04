import { readFileSync } from "node:fs";
import { adjudications } from "./adjudication";

interface Miss {
  readonly candidate?: {
    readonly abstain: boolean;
    readonly confidence: number;
  };
  readonly emittedRelation?: string;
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

const verdictOf = new Map(
  adjudications.map(({ from, to, verdict }) => [`${from}\n${to}`, verdict])
);
const twinOf = new Map(
  adjudications.flatMap(({ from, to, verdict }) =>
    verdict === "twin"
      ? [
          [from, to],
          [to, from],
        ]
      : []
  )
);

const missBucket = (c: Case, miss: Miss): Bucket => {
  const verdict = verdictOf.get(`${c.focal}\n${miss.to}`);
  if (verdict === "unreachable" || !miss.visible) {
    return "f-scorer-artifact";
  }
  if (miss.emittedRelation && miss.emittedRelation !== miss.rel) {
    return "f-scorer-artifact";
  }
  const twin = twinOf.get(miss.to);
  if (
    verdict === "demote" ||
    (twin && c.falsePositives.some(({ target }) => target === twin))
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
  const verdict = verdictOf.get(`${c.focal}\n${fp.target}`);
  const twin = twinOf.get(fp.target);
  if (
    verdict === "acceptable" ||
    verdict === "demote" ||
    verdict === "required" ||
    (twin && twin !== c.focal && c.gold.some(({ to }) => to === twin))
  ) {
    return "d-gold-ambiguous";
  }
  if (c.gold.some(({ to }) => to === fp.target)) {
    return "f-scorer-artifact";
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
