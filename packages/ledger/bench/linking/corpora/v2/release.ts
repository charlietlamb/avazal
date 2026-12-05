import { hashRank } from "./github";
import type { Label } from "./label";
import { STRATA } from "./spec";

export const RELEASE = {
  version: "v2.0-dev",
  perStratum: 40,
  clusterCap: 5,
} as const;

export const releaseLabels = (labels: readonly Label[]) =>
  STRATA.flatMap((stratum) => {
    const perCluster = new Map<string, number>();
    return labels
      .filter((label) => label.stratum === stratum && label.status === "gold")
      .toSorted((a, b) => hashRank(a.focal).localeCompare(hashRank(b.focal)))
      .filter(({ cluster }) => {
        const taken = perCluster.get(cluster) ?? 0;
        perCluster.set(cluster, taken + 1);
        return taken < RELEASE.clusterCap;
      })
      .slice(0, RELEASE.perStratum);
  });
