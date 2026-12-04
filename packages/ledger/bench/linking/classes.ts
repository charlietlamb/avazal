import type { CallRecord, Decision } from "../../src/links/cascade";
import type { LinkInput } from "../../src/links/link-input";
import { isTrusted, type TieredLink } from "../../src/links/policy";
import { threadRootOf } from "../../src/links/structural";
import { calibration, groupBest } from "./calibration";
import { recall, record, type Tally, tally } from "./class-tally";
import { costReport } from "./cost";
import type { KeyPoint, Point } from "./gates";
import { ratio, wilson } from "./tally";
import { edgeKey, type Split, type Truth } from "./truth";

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

export const decisionClass = (d: ClassDecision) =>
  d.rel === "touches" ? "touches" : `${d.sourceKind}→${d.kind}`;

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
  const trustedRels = new Map<string, Set<string>>();
  for (const e of strong) {
    const key = edgeKey(e.from, "", e.to);
    trustedRels.set(key, (trustedRels.get(key) ?? new Set()).add(e.rel));
  }
  const decisions = run.decisions.filter((d) => inSplit(d.source));
  const correct = (d: ClassDecision) => truth.edge(d.source, d.rel, d.target);
  const chosen = decisions.filter((d) => d.chosen);
  const classes = new Map<string, Tally>();
  const paraphrase = new Map<string, Tally>();
  const lost = new Map<string, Map<string, number>>();
  const trustedOtherRel = new Map<string, Map<string, number>>();
  for (const link of truth.links) {
    const { source: from, cls, rel } = link;
    if (!inSplit(from)) {
      continue;
    }
    const ends = (d: ClassDecision) =>
      d.source === from && d.target === link.to;
    const hit = (d: ClassDecision) => ends(d) && d.rel === rel;
    const trusted = trustedEdges.has(edgeKey(from, rel, link.to));
    const otherRels = trusted
      ? []
      : [...(trustedRels.get(edgeKey(from, "", link.to)) ?? [])];
    for (const other of otherRels) {
      countInto(trustedOtherRel, cls, `${other}≠${rel}`);
    }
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
        trustedRels.has(edgeKey(from, "", link.to)) || chosen.some(ends),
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
            trustedOtherRel: Object.fromEntries(
              trustedOtherRel.get(name) ?? []
            ),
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
