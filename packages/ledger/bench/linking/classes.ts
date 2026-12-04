import type { CallRecord, Decision } from "../../src/links/cascade";
import type { LinkInput } from "../../src/links/link-input";
import type { LinkRow } from "../../src/links/linker";
import { isTrusted } from "../../src/links/policy";
import { threadRootOf } from "../../src/links/structural";
import { subjectKind } from "../../src/links/subject-kind";
import { calibration, groupBest } from "./calibration";
import { costReport } from "./cost";
import { clustersOver } from "./evaluate";
import type { KeyPoint, Point } from "./gates";
import { ratio, wilson } from "./tally";
import type { Split, Truth } from "./truth";

export interface ClassRun {
  readonly calls: readonly CallRecord[];
  readonly decisions: readonly Decision[];
  readonly rows: readonly LinkRow[];
}

const kindName = (subject: string) => {
  const kind = subjectKind(subject);
  return kind === "message" ? "thread" : kind;
};

const decisionClass = (d: Decision) =>
  d.rel === "touches" ? "touches" : `${d.sourceKind}→${d.kind}`;

const implicit = /paraphrase|none|cross-reference|see|related/u;

const tally = () => ({
  total: 0,
  trusted: 0,
  found: 0,
  reached: 0,
  shortlisted: 0,
  open: 0,
});

type Tally = ReturnType<typeof tally>;

interface Outcome {
  readonly found: boolean;
  readonly reached: boolean;
  readonly shortlisted: boolean;
  readonly trusted: boolean;
}

const record = (entry: Tally, outcome: Outcome) => {
  entry.total += 1;
  entry.trusted += Number(outcome.trusted);
  entry.found += Number(outcome.found);
  entry.reached += Number(outcome.reached);
  entry.open += Number(!outcome.trusted);
  entry.shortlisted += Number(!outcome.trusted && outcome.shortlisted);
};

const recall = (entry: Tally) => ({
  ...entry,
  recall: ratio(entry.found, entry.total),
  reach: ratio(entry.reached, entry.total),
  inferredRecall: ratio(entry.found - entry.trusted, entry.open),
  shortlistRecall: ratio(entry.shortlisted, entry.open),
});

const lossReason = (d: Decision) => {
  if (d.judge === undefined) {
    return d.stage;
  }
  return `${d.stage}:${d.judge >= 0.5 ? "judge-yes" : "judge-no"}`;
};

const countInto = (
  map: Map<string, Map<string, number>>,
  key: string,
  value: string
) => {
  const counts = map.get(key) ?? new Map<string, number>();
  counts.set(value, (counts.get(value) ?? 0) + 1);
  map.set(key, counts);
};

const neighboursOf = (edges: readonly { from: string; to: string }[]) => {
  const neighbours = new Map<string, Set<string>>();
  for (const { from, to } of edges) {
    for (const [a, b] of [
      [from, to],
      [to, from],
    ] as const) {
      const set = neighbours.get(a) ?? new Set<string>();
      set.add(b);
      neighbours.set(a, set);
    }
  }
  return neighbours;
};

export const classReport = (
  run: ClassRun,
  inputs: readonly LinkInput[],
  truth: Truth,
  split: Split
) => {
  const bySubject = new Map(inputs.map((input) => [input.subject, input]));
  const byId = new Map(inputs.map((input) => [input.id, input.subject]));
  const rootOf = (ref: string) => {
    const subject = byId.get(ref) ?? ref;
    const input = bySubject.get(subject);
    return input ? threadRootOf(input) : subject;
  };
  const inSplit = (subject: string) => truth.splitOf(subject) === split;
  const strong = run.rows
    .map((row) => row.assertion)
    .filter((a) => isTrusted(a) && a.rel !== "same_person")
    .map((a) => ({ from: rootOf(a.from), to: rootOf(a.to), rel: a.rel }));
  const direct = neighboursOf(strong);
  const reach = clustersOver(strong);
  const decisions = run.decisions.filter((d) => inSplit(d.source));
  const correct = (d: Decision) =>
    truth.sameItem(d.source, d.target) ||
    (d.rel === "touches" && truth.touches(d.source, d.target));
  const chosen = decisions.filter((d) => d.chosen);
  const classes = new Map<string, Tally>();
  const paraphrase = new Map<string, Tally>();
  const lost = new Map<string, Map<string, number>>();
  for (const link of truth.links) {
    const from = rootOf(link.fromSubject);
    if (!inSplit(from)) {
      continue;
    }
    const kind = kindName(link.to);
    const cls =
      link.rel === "touches" ? "touches" : `${kindName(from)}→${kind}`;
    const sameEnd = (target: string) =>
      kindName(target) === kind &&
      (target === link.to || truth.sameItem(target, link.to));
    const hit = (d: Decision) =>
      d.source === from && decisionClass(d) === cls && sameEnd(d.target);
    const trusted = [...(direct.get(from) ?? [])].some(sameEnd);
    const found = trusted || chosen.some(hit);
    const reached =
      reach.find(from) === reach.find(link.to) ||
      chosen.some(
        (d) =>
          d.source === from &&
          (d.target === link.to || truth.sameItem(d.target, link.to))
      );
    const best = found
      ? undefined
      : decisions.filter(hit).sort((a, b) => b.final - a.final)[0];
    if (best) {
      countInto(lost, cls, lossReason(best));
    }
    const outcome = {
      trusted,
      found,
      reached,
      shortlisted: decisions.some(hit),
    };
    const entry = classes.get(cls) ?? tally();
    classes.set(cls, entry);
    record(entry, outcome);
    if (implicit.test(link.evidence)) {
      const para = paraphrase.get(cls) ?? tally();
      paraphrase.set(cls, para);
      record(para, outcome);
    }
  }
  const names = new Set([...classes.keys(), ...chosen.map(decisionClass)]);
  return {
    split,
    cost: costReport(run.calls, inputs, truth, split),
    classes: Object.fromEntries(
      [...names].sort().map((name) => {
        const mine = chosen.filter((d) => decisionClass(d) === name);
        const right = mine.filter(correct).length;
        const calibrated = groupBest(
          decisions.filter(
            (d) =>
              decisionClass(d) === name &&
              d.stage !== "abstain" &&
              d.stage !== "judge-failed"
          )
        ).map((d) => ({ p: d.final, ok: correct(d) }));
        const points: Point[] = mine.map((d) => ({
          p: d.final,
          ok: correct(d),
        }));
        const keyPoints: KeyPoint[] = mine.map((d) => ({
          feature: d.feature,
          judge: d.judge,
          ok: correct(d),
          unembedded: d.unembedded,
        }));
        return [
          name,
          {
            suggested: mine.length,
            precision: ratio(right, mine.length),
            ci95: wilson(right, mine.length),
            unembedded: mine.filter((d) => d.unembedded).length,
            links: recall(classes.get(name) ?? tally()),
            paraphrase: recall(paraphrase.get(name) ?? tally()),
            lost: Object.fromEntries(lost.get(name) ?? []),
            calibration: (({ n, brier, ece }) => ({ n, brier, ece }))(
              calibration(calibrated.map(({ p, ok }) => ({ p, label: ok })))
            ),
            calibrated,
            points,
            keyPoints,
            wrong: mine
              .filter((d) => !correct(d))
              .map((d) => ({
                source: d.source,
                target: d.target,
                final: d.final,
                feature: d.feature,
                stage: d.stage,
              })),
          },
        ];
      })
    ),
  };
};
