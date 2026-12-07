import type { DocKind, WorkDoc } from "./work-doc";

export interface JudgedLink {
  readonly confidence: number;
  readonly evidence: readonly string[];
  readonly from: string;
  readonly method: string;
  readonly rel: string;
  readonly to: string;
}

const WORK: ReadonlySet<DocKind> = new Set(["pull request", "ticket", "issue"]);
const TASK: ReadonlySet<DocKind> = new Set(["ticket", "issue"]);

const oriented = (a: WorkDoc, b: WorkDoc) => {
  if (a.kind === "thread" && WORK.has(b.kind)) {
    return { from: a, to: b, rel: "discusses" };
  }
  if (a.kind === "pull request" && TASK.has(b.kind)) {
    return { from: a, to: b, rel: "implements" };
  }
  return;
};

const EXISTED_WITHIN = 3_600_000;

const pairOf = (a: WorkDoc, b: WorkDoc) => {
  const pair = oriented(a, b) ?? oriented(b, a);
  return pair && pair.to.first <= pair.from.first + EXISTED_WITHIN
    ? pair
    : undefined;
};

export const judgedPair = (source: WorkDoc, target: WorkDoc) => {
  const pair = pairOf(source, target);
  return pair && { from: pair.from.firstEvent, to: pair.to.subject };
};

export const judgeable = (a: WorkDoc, b: WorkDoc) => pairOf(a, b) !== undefined;

const SHOW = 0.5;
const MAX_LINKS = 3;

const spread = (targets: readonly WorkDoc[]) =>
  new Set(targets.map((doc) => doc.kind)).size < targets.length;

const methodOf = (rel: string, cited: boolean) =>
  rel === "implements" && cited ? "judge-cued" : `judge-${rel}`;

export interface JudgedContext {
  readonly cited?: ReadonlySet<string>;
  readonly several?: (doc: WorkDoc) => number;
}

export const judgedLinks = (
  source: WorkDoc,
  answers: ReadonlyMap<WorkDoc, number>,
  { cited = new Set(), several = () => 0 }: JudgedContext = {}
): JudgedLink[] => {
  const chosen = [...answers]
    .filter(([, p]) => p >= SHOW)
    .sort(([, a], [, b]) => b - a)
    .slice(0, MAX_LINKS)
    .flatMap(([target, p]) => {
      const pair = pairOf(source, target);
      return pair ? [{ target, p, pair }] : [];
    });
  const fanned = chosen.filter(({ pair }) => pair.from === source);
  const crowded =
    fanned.length > 1 &&
    (several(source) >= SHOW || spread(fanned.map(({ target }) => target)));
  return chosen.map(({ target, p, pair }) => {
    const shared =
      (crowded && pair.from === source) || several(pair.from) >= SHOW;
    const rel = shared ? "touches" : pair.rel;
    return {
      from: pair.from.firstEvent,
      to: pair.to.subject,
      rel,
      method: methodOf(rel, cited.has(target.subject)),
      confidence: Math.round(p * 100) / 100,
      evidence: [source.firstEvent, target.firstEvent],
    };
  });
};
