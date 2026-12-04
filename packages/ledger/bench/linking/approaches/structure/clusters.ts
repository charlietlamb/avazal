import type { LinkInput } from "../../../../src/links/link-input";
import { subjectKind } from "../../../../src/links/subject-kind";
import { partition, type SignedEdge } from "./partition";
import { anchors, evidenceOf, type Profile, profile } from "./profile";

export interface WorkCluster {
  readonly members: readonly Profile[];
  readonly support: readonly Profile[];
  readonly target: string;
}

const affinity = (a: Profile, b: Profile) => {
  const forward = evidenceOf(a, b);
  const reverse = evidenceOf(b, a);
  const score = Math.max(forward.score, reverse.score);
  if (forward.ref || reverse.ref) {
    return score;
  }
  return subjectKind(a.event.subject) !== subjectKind(b.event.subject) &&
    Math.max(forward.shared, reverse.shared) >= 2 &&
    score >= 0.4
    ? score
    : 0;
};

const group = (candidate: Profile): WorkCluster => ({
  members: [candidate],
  support: [],
  target: candidate.event.subject,
});

export const batchClusters = (history: readonly LinkInput[]) => {
  const profiles = anchors(history).map(profile);
  const edges: SignedEdge[] = profiles.flatMap((left, i) =>
    profiles.slice(i + 1).map((right) => ({
      left: left.event.subject,
      right: right.event.subject,
      weight: affinity(left, right),
    }))
  );
  const partitions = partition(
    profiles.map(({ event }) => event.subject),
    edges
  );
  return [...new Set(partitions.values())].flatMap((subjects) => {
    const members = profiles.filter(({ event }) =>
      subjects.includes(event.subject)
    );
    const [first] = members;
    return first ? [{ members, support: [], target: first.event.subject }] : [];
  });
};

export const onlineClusters = (history: readonly LinkInput[]) => {
  const clusters: WorkCluster[] = [];
  for (const event of history) {
    const candidate = profile(event);
    const owner = clusters.findIndex(({ members }) =>
      members.some(({ event: member }) => member.subject === event.subject)
    );
    const kind = subjectKind(event.subject);
    const isWorkAnchor = kind === "pr" || kind === "ticket";
    if (owner !== -1) {
      const cluster = clusters[owner];
      if (cluster) {
        clusters[owner] = {
          ...cluster,
          members: cluster.members.map((member) =>
            member.event.subject === event.subject ? candidate : member
          ),
        };
      }
      continue;
    }
    const [first, second] = clusters
      .map((cluster, index) => ({
        cluster,
        index,
        score: Math.max(
          ...cluster.members.map((member) =>
            isWorkAnchor
              ? affinity(candidate, member)
              : evidenceOf(candidate, member).score
          )
        ),
      }))
      .sort((a, b) => b.score - a.score);
    if (
      first &&
      first.score >= (isWorkAnchor ? 0.4 : 0.45) &&
      first.score - (second?.score ?? 0) >= 0.12
    ) {
      clusters[first.index] = isWorkAnchor
        ? { ...first.cluster, members: [...first.cluster.members, candidate] }
        : {
            ...first.cluster,
            support: [...first.cluster.support.slice(-3), candidate],
          };
    } else if (isWorkAnchor) {
      clusters.push(group(candidate));
    }
  }
  return clusters;
};
