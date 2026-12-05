import { hashRank } from "./github";
import type { Label } from "./label";
import { STRATA, type V2Split } from "./spec";

export interface ReleaseRule {
  readonly clusterCap: number;
  readonly perStratum: number;
}

export const RELEASE = {
  version: "v2.4-dev",
  automatedShare: 0.25,
  dev: { perStratum: 40, clusterCap: 5 },
  held: { perStratum: Number.POSITIVE_INFINITY, clusterCap: 1 },
} as const;

export const ruleOf = (split: V2Split): ReleaseRule =>
  split === "dev" ? RELEASE.dev : RELEASE.held;

const AUTOMATED = /(\[bot\]|^vercel|^github-actions)$/u;

export const automated = (actor: string | undefined) =>
  AUTOMATED.test(actor?.split(":").at(-1) ?? "");

export const automatedCap = (rule: ReleaseRule, humans: number) =>
  Math.floor(
    Number.isFinite(rule.perStratum)
      ? rule.perStratum * RELEASE.automatedShare
      : (humans * RELEASE.automatedShare) / (1 - RELEASE.automatedShare)
  );

const clusterCapped = (
  labels: readonly Label[],
  rule: ReleaseRule,
  keep: (label: Label) => boolean
) => {
  const perCluster = new Map<string, number>();
  return labels.filter((label) => {
    const taken = perCluster.get(label.cluster) ?? 0;
    if (taken >= rule.clusterCap || !keep(label)) {
      return false;
    }
    perCluster.set(label.cluster, taken + 1);
    return true;
  });
};

export const releaseLabels = (
  labels: readonly Label[],
  actorOf: (focal: string) => string | undefined,
  status: "gold" | "disputed" = "gold",
  rule: ReleaseRule = RELEASE.dev
) =>
  STRATA.flatMap((stratum) => {
    const ranked = labels
      .filter((label) => label.stratum === stratum && label.status === status)
      .toSorted((a, b) => hashRank(a.focal).localeCompare(hashRank(b.focal)));
    const isMachine = ({ focal }: Label) => automated(actorOf(focal));
    const humans = Math.min(
      rule.perStratum,
      clusterCapped(ranked, rule, (label) => !isMachine(label)).length
    );
    const cap = automatedCap(rule, humans);
    let machines = 0;
    return clusterCapped(ranked, rule, (label) => {
      if (!isMachine(label)) {
        return true;
      }
      machines += 1;
      return machines <= cap;
    }).slice(0, rule.perStratum);
  });
