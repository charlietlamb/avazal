import type { Decision } from "../../src/links/cascade";
import { Clusters, type Edge } from "../../src/links/clusters";
import type { OrgMember } from "../../src/links/identity";
import type { LinkInput } from "../../src/links/link-input";
import type { LinkRow } from "../../src/links/linker";
import { clusterRels, sharedRels } from "../../src/links/policy";
import { calibration, groupBest } from "./calibration";
import { bump, type Count, ratio, summarize } from "./tally";
import type { Split, Truth } from "./truth";

export interface Evaluated {
  readonly decisions: readonly Decision[];
  readonly rows: readonly LinkRow[];
}

export const strongTiers = new Set([
  "verified",
  "asserted",
  "extracted",
  "confirmed",
]);
const thresholds = [0.5, 0.6, 0.7, 0.8, 0.9, 0.95] as const;

const relClass = (rel: string) => {
  if (clusterRels.has(rel as never)) {
    return "bridge";
  }
  return sharedRels.has(rel as never) ? "shared" : "context";
};

const isCorrect = (truth: Truth, from: string, to: string, cls: string) =>
  truth.sameItem(from, to) ||
  truth.sameShared(from, to) ||
  (cls !== "bridge" && truth.touches(from, to));

export const clustersOver = (edges: Iterable<Edge>) => {
  const clusters = new Clusters();
  for (const edge of edges) {
    clusters.add(edge);
  }
  return clusters;
};

const byItem = (subjects: Iterable<string>, truth: Truth) => {
  const out = new Map<string, Set<string>>();
  for (const subject of subjects) {
    for (const item of truth.itemsOf(subject)) {
      const set = out.get(item) ?? new Set<string>();
      set.add(subject);
      out.set(item, set);
    }
  }
  return out;
};

const overlap = (
  subject: string,
  groups: ReadonlyMap<string, ReadonlySet<string>>,
  truth: Truth
) => {
  const union = new Set<string>();
  for (const item of truth.itemsOf(subject)) {
    for (const other of groups.get(item) ?? []) {
      union.add(other);
    }
  }
  return union.size;
};

const bcubed = (
  clusters: Clusters,
  universe: readonly string[],
  truth: Truth
) => {
  const byRoot = new Map<string, string[]>();
  for (const subject of universe) {
    const root = clusters.find(subject);
    const list = byRoot.get(root) ?? [];
    list.push(subject);
    byRoot.set(root, list);
  }
  const all = byItem(universe, truth);
  let precision = 0;
  let recall = 0;
  for (const members of byRoot.values()) {
    const local = byItem(members, truth);
    for (const subject of members) {
      const hit = overlap(subject, local, truth);
      precision += hit / members.length;
      recall += hit / Math.max(1, overlap(subject, all, truth));
    }
  }
  return {
    precision: ratio(precision, universe.length),
    recall: ratio(recall, universe.length),
  };
};

export const evaluate = (
  result: Evaluated,
  inputs: readonly LinkInput[],
  truth: Truth,
  members: readonly OrgMember[],
  split?: Split
) => {
  const subjects = new Map(inputs.map((input) => [input.id, input.subject]));
  const subjectOf = (ref: string) => subjects.get(ref) ?? ref;
  const inSplit = (subject: string) =>
    split === undefined || truth.splitOf(subject) === split;
  const edges = new Map<string, Count>();
  const methods = new Map<string, Count>();
  const identity = new Map<string, Count>();
  const strong: Edge[] = [];
  const weak: Edge[] = [];
  const identified = new Map<string, string>();
  const mistakes = new Map<
    string,
    { from: string; to: string; quote?: string }[]
  >();
  for (const { assertion } of result.rows) {
    const { rel, tier, method } = assertion;
    if (rel === "same_person") {
      const expected = truth.actors.get(assertion.from)?.personId;
      bump(identity, tier, expected === assertion.to);
      if (expected === assertion.to) {
        identified.set(assertion.from, tier);
      }
      continue;
    }
    if (rel === "part_of") {
      continue;
    }
    const from = subjectOf(assertion.from);
    const to = subjectOf(assertion.to);
    (strongTiers.has(tier) ? strong : weak).push({ from, to, rel });
    if (!inSplit(from)) {
      continue;
    }
    const cls = relClass(rel);
    const ok = isCorrect(truth, from, to, cls);
    bump(edges, `${tier}/${cls}`, ok);
    const key = `${tier}/${method}/${cls}`;
    bump(methods, key, ok);
    const sample = mistakes.get(key) ?? [];
    if (!ok && sample.length < 3) {
      sample.push({
        from: assertion.from,
        to,
        quote: assertion.evidence[0]?.quote,
      });
      mistakes.set(key, sample);
    }
  }
  const trusted = clustersOver(strong);
  const suggested = clustersOver([...strong, ...weak]);
  const links = truth.links.filter((link) => inSplit(link.fromSubject));
  const considered = new Map<string, Set<string>>();
  for (const decision of result.decisions) {
    const roots = considered.get(decision.target) ?? new Set<string>();
    roots.add(trusted.find(decision.source));
    considered.set(decision.target, roots);
  }
  const recall = new Map<
    string,
    { total: number; trusted: number; suggested: number; blocked: number }
  >();
  for (const link of links) {
    const entry = recall.get(link.evidence) ?? {
      total: 0,
      trusted: 0,
      suggested: 0,
      blocked: 0,
    };
    entry.total += 1;
    entry.blocked += Number(
      considered.get(link.to)?.has(trusted.find(link.fromSubject)) === true
    );
    entry.trusted += Number(
      trusted.find(link.fromSubject) === trusted.find(link.to)
    );
    entry.suggested += Number(
      suggested.find(link.fromSubject) === suggested.find(link.to)
    );
    recall.set(link.evidence, entry);
  }
  const decisions = result.decisions.filter((d) => inSplit(d.source));
  const conclusive = decisions.filter(
    (d) => d.stage !== "abstain" && d.stage !== "judge-failed"
  );
  const best = groupBest(conclusive);
  const sweep = thresholds.map((t) => {
    const kept = best.filter((d) => d.final >= t);
    const covered = clustersOver([
      ...strong,
      ...kept.map(
        (d): Edge => ({ from: d.source, to: d.target, rel: "discusses" })
      ),
    ]);
    const found = links.filter(
      (link) => covered.find(link.fromSubject) === covered.find(link.to)
    ).length;
    return {
      threshold: t,
      suggestions: kept.length,
      precision: ratio(
        kept.filter((d) => truth.sameItem(d.source, d.target)).length,
        kept.length
      ),
      linkRecall: ratio(found, links.length),
    };
  });
  const universe = [...new Set(inputs.map((input) => input.subject))].filter(
    (subject) => truth.itemsOf(subject).size > 0 && inSplit(subject)
  );
  const known = new Set(members.flatMap((member) => member.actorKeys));
  const resolvable = [...truth.actors.values()].filter(
    (actor) => actor.personId !== null && !known.has(actor.actor)
  );
  return {
    edges: summarize(edges),
    methods: summarize(methods),
    mistakes: Object.fromEntries(mistakes),
    recall: Object.fromEntries(
      [...recall.entries()].map(([evidence, entry]) => [
        evidence,
        {
          ...entry,
          blockedRecall: ratio(entry.blocked, entry.total),
          trustedRecall: ratio(entry.trusted, entry.total),
          suggestedRecall: ratio(entry.suggested, entry.total),
        },
      ])
    ),
    stages: Object.fromEntries(
      ["abstain", "accept", "judged", "judge-failed", "scored"].map((stage) => [
        stage,
        new Set(
          decisions
            .filter((d) => d.stage === stage)
            .map((d) => `${d.source}|${d.kind}`)
        ).size,
      ])
    ),
    calibration: {
      pairs: calibration(
        conclusive.map((d) => ({
          p: d.final,
          label: truth.sameItem(d.source, d.target),
        }))
      ),
      best: calibration(
        best.map((d) => ({
          p: d.final,
          label: truth.sameItem(d.source, d.target),
        }))
      ),
    },
    sweep,
    workItems: {
      trusted: bcubed(trusted, universe, truth),
      withSuggestions: bcubed(suggested, universe, truth),
    },
    identity: {
      emitted: summarize(identity),
      resolvable: resolvable.length,
      found: Object.fromEntries(
        ["extracted", "inferred"].map((tier) => [
          tier,
          ratio(
            resolvable.filter((actor) => identified.get(actor.actor) === tier)
              .length,
            resolvable.length
          ),
        ])
      ),
    },
  };
};
