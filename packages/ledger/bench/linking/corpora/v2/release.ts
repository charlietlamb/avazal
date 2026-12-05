import { hashRank } from "./github";
import type { Label } from "./label";
import { STRATA } from "./spec";

export const RELEASE = {
  version: "v2.2-dev",
  perStratum: 40,
  clusterCap: 5,
  automatedCap: 10,
} as const;

const AUTOMATED = /(\[bot\]|^vercel|^github-actions)$/u;

export const automated = (actor: string | undefined) =>
  AUTOMATED.test(actor?.split(":").at(-1) ?? "");

export const releaseLabels = (
  labels: readonly Label[],
  actorOf: (focal: string) => string | undefined,
  status: "gold" | "disputed" = "gold"
) =>
  STRATA.flatMap((stratum) => {
    const perCluster = new Map<string, number>();
    let machine = 0;
    return labels
      .filter((label) => label.stratum === stratum && label.status === status)
      .toSorted((a, b) => hashRank(a.focal).localeCompare(hashRank(b.focal)))
      .filter(({ cluster, focal }) => {
        const taken = perCluster.get(cluster) ?? 0;
        if (taken >= RELEASE.clusterCap) {
          return false;
        }
        if (automated(actorOf(focal))) {
          if (machine >= RELEASE.automatedCap) {
            return false;
          }
          machine += 1;
        }
        perCluster.set(cluster, taken + 1);
        return true;
      })
      .slice(0, RELEASE.perStratum);
  });
