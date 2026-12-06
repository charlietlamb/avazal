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

export const pairOf = (a: WorkDoc, b: WorkDoc) =>
  oriented(a, b) ?? oriented(b, a);

export const judgeable = (a: WorkDoc, b: WorkDoc) => pairOf(a, b) !== undefined;

const SHOW = 0.5;
const MAX_LINKS = 3;

export const judgedLinks = (
  source: WorkDoc,
  answers: ReadonlyMap<WorkDoc, number>
): JudgedLink[] =>
  [...answers]
    .filter(([, p]) => p >= SHOW)
    .sort(([, a], [, b]) => b - a)
    .slice(0, MAX_LINKS)
    .flatMap(([target, p]) => {
      const pair = pairOf(source, target);
      return pair
        ? [
            {
              from: pair.from.firstEvent,
              to: pair.to.subject,
              rel: pair.rel,
              method: `judge-${pair.rel}`,
              confidence: Math.round(p * 100) / 100,
              evidence: [source.firstEvent, target.firstEvent],
            },
          ]
        : [];
    });
