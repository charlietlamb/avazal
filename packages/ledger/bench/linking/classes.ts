import type { CallRecord, Decision } from "../../src/links/cascade";
import type { LinkInput } from "../../src/links/link-input";
import type { LinkRow } from "../../src/links/linker";
import { consensusOf } from "../../src/links/route";
import { threadRootOf } from "../../src/links/structural";
import { subjectKind } from "../../src/links/subject-kind";
import { calibration, groupBest } from "./calibration";
import { clustersOver, strongTiers } from "./evaluate";
import { clopperLower, ratio, wilson } from "./tally";
import type { Split, Truth } from "./truth";

export interface ClassRun {
  readonly calls: readonly CallRecord[];
  readonly decisions: readonly Decision[];
  readonly rows: readonly LinkRow[];
}

export interface Point {
  readonly ok: boolean;
  readonly p: number;
}

const kindName = (subject: string) => {
  const kind = subjectKind(subject);
  return kind === "message" ? "thread" : kind;
};

const decisionClass = (d: Decision) =>
  d.rel === "touches" ? "touches" : `${d.sourceKind}→${d.kind}`;

const implicit = /paraphrase|none|cross-reference|see|related/u;

const BARS = Array.from({ length: 50 }, (_, i) => (50 + i) / 100);

const gateCurve = (points: readonly Point[], minN = 200) =>
  BARS.map((bar) => {
    const kept = points.filter((point) => point.p >= bar);
    const correct = kept.filter((point) => point.ok).length;
    const lower = clopperLower(correct, kept.length);
    return {
      bar,
      n: kept.length,
      correct,
      lower,
      passes: kept.length >= minN && lower >= 0.97,
    };
  });

type Curve = ReturnType<typeof gateCurve>;

const DEV_PRECISION = 0.985;

export const verdict = (dev: Curve, test: Curve) => {
  const chosen = dev.find(
    (point) => point.n >= 20 && point.correct / point.n >= DEV_PRECISION
  );
  const held = chosen && test.find((point) => point.bar === chosen.bar);
  return held
    ? {
        bar: held.bar,
        n: held.n,
        correct: held.correct,
        lower: held.lower,
        passes: held.passes,
      }
    : null;
};

const percentile = (values: readonly number[], q: number) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length === 0
    ? null
    : (sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ??
        null);
};

const tally = () => ({
  total: 0,
  trusted: 0,
  found: 0,
  shortlisted: 0,
  open: 0,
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

const record = (
  entry: ReturnType<typeof tally>,
  linked: boolean,
  found: boolean,
  shortlisted: boolean
) => {
  entry.total += 1;
  entry.trusted += Number(linked);
  entry.found += Number(found);
  entry.open += Number(!linked);
  entry.shortlisted += Number(!linked && shortlisted);
};

export const classReport = (
  run: ClassRun,
  inputs: readonly LinkInput[],
  truth: Truth,
  split: Split
) => {
  const bySubject = new Map(inputs.map((input) => [input.subject, input]));
  const byId = new Map(inputs.map((input) => [input.id, input.subject]));
  const subjectOf = (ref: string) => byId.get(ref) ?? ref;
  const rootOf = (subject: string) => {
    const input = bySubject.get(subject);
    return input ? threadRootOf(input) : subject;
  };
  const inSplit = (subject: string) => truth.splitOf(subject) === split;
  const trusted = clustersOver(
    run.rows
      .map((row) => row.assertion)
      .filter((a) => strongTiers.has(a.tier) && a.rel !== "same_person")
      .map((a) => ({
        from: subjectOf(a.from),
        to: subjectOf(a.to),
        rel: a.rel,
      }))
  );
  const decisions = run.decisions.filter((d) => inSplit(d.source));
  const correct = (d: Decision) =>
    truth.sameItem(d.source, d.target) ||
    (d.rel === "touches" && truth.touches(d.source, d.target));
  const chosen = decisions.filter((d) => d.chosen);
  const classes = new Map<string, ReturnType<typeof tally>>();
  const paraphrase = new Map<string, ReturnType<typeof tally>>();
  const lost = new Map<string, Map<string, number>>();
  for (const link of truth.links) {
    const from = rootOf(link.fromSubject);
    if (!inSplit(from)) {
      continue;
    }
    const cls =
      link.rel === "touches"
        ? "touches"
        : `${kindName(from)}→${kindName(link.to)}`;
    const linked = trusted.find(from) === trusted.find(link.to);
    const hit = (d: Decision) =>
      d.source === from &&
      (truth.sameItem(d.target, link.to) || d.target === link.to);
    const targets = [classes.get(cls) ?? tally()];
    classes.set(cls, targets[0] as ReturnType<typeof tally>);
    if (implicit.test(link.evidence)) {
      const entry = paraphrase.get(cls) ?? tally();
      paraphrase.set(cls, entry);
      targets.push(entry);
    }
    const found = linked || chosen.some(hit);
    const best = found
      ? undefined
      : decisions.filter(hit).sort((a, b) => b.final - a.final)[0];
    if (best) {
      countInto(lost, cls, lossReason(best));
    }
    for (const entry of targets) {
      record(entry, linked, found, decisions.some(hit));
    }
  }
  const recall = (entry: ReturnType<typeof tally>) => ({
    ...entry,
    recall: ratio(entry.found, entry.total),
    inferredRecall: ratio(entry.found - entry.trusted, entry.open),
    shortlistRecall: ratio(entry.shortlisted, entry.open),
  });
  const names = new Set([...classes.keys(), ...chosen.map(decisionClass)]);
  const linkCalls = run.calls.filter((call) => call.purpose === "link");
  return {
    split,
    cost: {
      calls: linkCalls.length,
      usd: linkCalls.reduce((sum, call) => sum + call.costUsd, 0),
      freshUsd: linkCalls
        .filter((call) => !call.cached)
        .reduce((sum, call) => sum + call.costUsd, 0),
      freshCalls: linkCalls.filter((call) => !call.cached).length,
      inputTokens: linkCalls.reduce((sum, call) => sum + call.inputTokens, 0),
      usdPer1kEvents:
        (linkCalls.reduce((sum, call) => sum + call.costUsd, 0) * 1000) /
        Math.max(1, inputs.length),
      callsPer1kEvents: (linkCalls.length * 1000) / Math.max(1, inputs.length),
      p95Ms: percentile(
        linkCalls.filter((call) => call.ms > 0).map((call) => call.ms),
        0.95
      ),
    },
    classes: Object.fromEntries(
      [...names].sort().map((name) => {
        const mine = chosen.filter((d) => decisionClass(d) === name);
        const right = mine.filter(correct).length;
        const points = groupBest(
          decisions.filter(
            (d) =>
              decisionClass(d) === name &&
              d.stage !== "abstain" &&
              d.stage !== "judge-failed"
          )
        ).map((d) => ({ p: d.final, ok: correct(d) }));
        const gate = gateCurve(
          mine.map((d) => ({ p: d.final, ok: correct(d) }))
        );
        const twoKey = gateCurve(
          mine.map((d) => ({ p: consensusOf(d), ok: correct(d) }))
        );
        return [
          name,
          {
            suggested: mine.length,
            precision: ratio(right, mine.length),
            ci95: wilson(right, mine.length),
            links: recall(classes.get(name) ?? tally()),
            paraphrase: recall(paraphrase.get(name) ?? tally()),
            lost: Object.fromEntries(lost.get(name) ?? []),
            calibration: (({ n, brier, ece }) => ({ n, brier, ece }))(
              calibration(points.map(({ p, ok }) => ({ p, label: ok })))
            ),
            gate,
            twoKey,
            points,
            wrong: mine
              .filter((d) => !correct(d))
              .map((d) => ({
                source: d.source,
                target: d.target,
                final: d.final,
                stage: d.stage,
              })),
          },
        ];
      })
    ),
  };
};
