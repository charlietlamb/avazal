import type { CallRecord, Decision } from "../../src/links/cascade";
import type { LinkInput } from "../../src/links/link-input";
import { isTrusted, type TieredLink } from "../../src/links/policy";
import { threadRootOf } from "../../src/links/structural";
import { subjectKind } from "../../src/links/subject-kind";
import { calibration, groupBest } from "./calibration";
import { recall, record, type Tally, tally } from "./class-tally";
import type { CorpusLink } from "./corpus";
import { costReport } from "./cost";
import { clustersOver } from "./evaluate";
import type { KeyPoint, Point } from "./gates";
import { ratio, wilson } from "./tally";
import type { Split, Truth } from "./truth";

export type ClassDecision = Pick<
  Decision,
  | "chosen"
  | "feature"
  | "final"
  | "judge"
  | "kind"
  | "rel"
  | "source"
  | "sourceKind"
  | "stage"
  | "target"
  | "unembedded"
>;

export interface ClassRun {
  readonly calls: readonly CallRecord[];
  readonly decisions: readonly ClassDecision[];
  readonly rows: readonly {
    readonly assertion: TieredLink & { readonly from: string; to: string };
  }[];
}

const kindName = (subject: string) => {
  const kind = subjectKind(subject);
  return kind === "message" ? "thread" : kind;
};

const decisionClass = (d: ClassDecision) =>
  d.rel === "touches" ? "touches" : `${d.sourceKind}→${d.kind}`;

const labelRels = new Set(["discusses", "implements", "touches"]);

const impliedRel = (cls: string) => {
  if (cls === "touches") {
    return "touches";
  }
  return cls.startsWith("thread→") ? "discusses" : "implements";
};

const labelledRel = (link: CorpusLink, cls: string) =>
  link.rel && labelRels.has(link.rel) ? link.rel : impliedRel(cls);

const edgeKey = (from: string, rel: string, to: string) =>
  `${from}\n${rel}\n${to}`;

const implicit = /paraphrase|none|cross-reference|see|related/u;

const lossReason = (d: ClassDecision) => {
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
  const trustedEdges = new Set(strong.map((e) => edgeKey(e.from, e.rel, e.to)));
  const trustedEnds = new Set(strong.map((e) => edgeKey(e.from, "", e.to)));
  const reach = clustersOver(strong);
  const labelled = truth.links.map((link) => {
    const from = rootOf(link.fromSubject);
    const cls =
      link.rel === "touches"
        ? "touches"
        : `${kindName(from)}→${kindName(link.to)}`;
    return { link, from, cls, rel: labelledRel(link, cls) };
  });
  const gold = new Set(labelled.map((l) => edgeKey(l.from, l.rel, l.link.to)));
  const decisions = run.decisions.filter((d) => inSplit(d.source));
  const correct = (d: ClassDecision) =>
    gold.has(edgeKey(d.source, d.rel, d.target));
  const sameWork = (d: ClassDecision) =>
    truth.sameItem(d.source, d.target) ||
    (d.rel === "touches" && truth.touches(d.source, d.target));
  const chosen = decisions.filter((d) => d.chosen);
  const classes = new Map<string, Tally>();
  const paraphrase = new Map<string, Tally>();
  const lost = new Map<string, Map<string, number>>();
  for (const { link, from, cls, rel } of labelled) {
    if (!inSplit(from)) {
      continue;
    }
    const ends = (d: ClassDecision) =>
      d.source === from && d.target === link.to;
    const hit = (d: ClassDecision) => ends(d) && d.rel === rel;
    const trusted = trustedEdges.has(edgeKey(from, rel, link.to));
    const found = trusted || chosen.some(hit);
    const best = found
      ? undefined
      : decisions.filter(hit).sort((a, b) => b.final - a.final)[0];
    if (best) {
      countInto(lost, cls, lossReason(best));
    }
    const outcome = {
      trusted,
      found,
      endpoints:
        trustedEnds.has(edgeKey(from, "", link.to)) || chosen.some(ends),
      reached:
        reach.find(from) === reach.find(link.to) ||
        chosen.some(
          (d) => d.source === from && truth.sameItem(d.target, link.to)
        ),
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
            sameWorkPrecision: ratio(mine.filter(sameWork).length, mine.length),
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
                rel: d.rel,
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
