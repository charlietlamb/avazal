import { type GoldDoc, goldDocs, overlaps } from "./corpus-view";
import type { JudgeCall } from "./judges";

const SHOW = 0.5;
const WORK = new Set(["pull request", "ticket"]);

const judgeable = (a: GoldDoc, b: GoldDoc) =>
  (a.kind === "thread" && WORK.has(b.kind)) ||
  (b.kind === "thread" && WORK.has(a.kind)) ||
  (a.kind === "pull request" && b.kind === "ticket") ||
  (b.kind === "pull request" && a.kind === "ticket");

const pairKey = (org: string, a: string, b: string) =>
  a < b ? `${org}|${a}|${b}` : `${org}|${b}|${a}`;

const kindPair = (a: GoldDoc, b: GoldDoc) =>
  [a.kind, b.kind].toSorted().join("–");

const ratio = (part: number, whole: number) => (whole === 0 ? 0 : part / whole);

interface GoldPair {
  readonly a: GoldDoc;
  readonly b: GoldDoc;
  readonly key: string;
  readonly kinds: string;
}

const shownPairs = (calls: readonly JudgeCall[]) => {
  const shown = new Map<string, number>();
  for (const call of calls) {
    for (const asked of call.candidates) {
      if (asked.subject !== undefined) {
        const key = pairKey(call.org, call.root, asked.subject);
        shown.set(key, Math.max(shown.get(key) ?? 0, asked.answer ?? 0));
      }
    }
  }
  return shown;
};

const goldPairs = () => {
  const docs = [...goldDocs.values()].filter((doc) => doc.kind !== "other");
  return docs.flatMap((a, index) =>
    docs
      .slice(index + 1)
      .filter(
        (b) =>
          a.org === b.org && judgeable(a, b) && overlaps(a.stories, b.stories)
      )
      .map(
        (b): GoldPair => ({
          key: pairKey(a.org, a.subject, b.subject),
          kinds: kindPair(a, b),
          a,
          b,
        })
      )
  );
};

const coverage = (
  gold: readonly GoldPair[],
  shown: ReadonlyMap<string, number>
) => ({
  gold: gold.length,
  presented: gold.filter(({ key }) => shown.has(key)).length,
  accepted: gold.filter(({ key }) => (shown.get(key) ?? 0) >= SHOW).length,
  ceiling: ratio(gold.filter(({ key }) => shown.has(key)).length, gold.length),
});

const docCoverage = (
  gold: readonly GoldPair[],
  shown: ReadonlyMap<string, number>
) => {
  const byDoc = Map.groupBy(
    gold.flatMap((pair) => [
      { doc: `${pair.a.org}|${pair.a.subject}`, key: pair.key },
      { doc: `${pair.b.org}|${pair.b.subject}`, key: pair.key },
    ]),
    ({ doc }) => doc
  );
  const docs = [...byDoc.values()];
  return {
    withGoldPartner: docs.length,
    anyPartnerPresented: docs.filter((pairs) =>
      pairs.some(({ key }) => shown.has(key))
    ).length,
    anyPartnerAccepted: docs.filter((pairs) =>
      pairs.some(({ key }) => (shown.get(key) ?? 0) >= SHOW)
    ).length,
  };
};

const shortlistCeiling = (calls: readonly JudgeCall[]) => {
  const shown = shownPairs(calls);
  const gold = goldPairs();
  const total = coverage(gold, shown);
  return {
    goldPairs: total.gold,
    presented: total.presented,
    accepted: total.accepted,
    ceiling: total.ceiling,
    byKind: Object.fromEntries(
      [...Map.groupBy(gold, ({ kinds }) => kinds)].map(([kinds, group]) => [
        kinds,
        coverage(group, shown),
      ])
    ),
    docs: docCoverage(gold, shown),
  };
};

const judgeStats = (calls: readonly JudgeCall[]) => {
  const asked = calls.flatMap((call) =>
    call.candidates.map((candidate) => ({ call, candidate }))
  );
  const resolved = asked.filter(
    ({ candidate }) =>
      candidate.subject !== undefined && candidate.answer !== undefined
  );
  const counts = { tp: 0, fp: 0, fn: 0, tn: 0 };
  for (const { call, candidate } of resolved) {
    const truth = overlaps(
      goldDocs.get(`${call.org}|${call.root}`)?.stories ?? [],
      goldDocs.get(`${call.org}|${candidate.subject}`)?.stories ?? new Set()
    );
    const said = (candidate.answer ?? 0) >= SHOW;
    if (said && truth) {
      counts.tp += 1;
    } else if (said) {
      counts.fp += 1;
    } else if (truth) {
      counts.fn += 1;
    } else {
      counts.tn += 1;
    }
  }
  const millis = calls.map(({ millis }) => millis).toSorted((a, b) => a - b);
  const models = [
    ...new Set(calls.flatMap(({ model }) => (model ? [model] : []))),
  ];
  return {
    calls: calls.length,
    errors: calls.filter(({ error }) => error).length,
    errorReasons: [
      ...new Set(calls.flatMap(({ error }) => (error ? [error] : []))),
    ],
    models,
    candidates: asked.length,
    unresolvedRefs: asked.filter(
      ({ candidate }) => candidate.subject === undefined
    ).length,
    medianMillis: millis[Math.floor(millis.length / 2)] ?? 0,
    p95Millis: millis[Math.floor(millis.length * 0.95)] ?? 0,
    goldAmongCandidates: counts.tp + counts.fn,
    ...counts,
    precision: ratio(counts.tp, counts.tp + counts.fp),
    recall: ratio(counts.tp, counts.tp + counts.fn),
  };
};

export const ceilingOf = (calls: readonly JudgeCall[]) => ({
  stats: judgeStats(calls),
  shortlist: shortlistCeiling(calls),
});
