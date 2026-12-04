import {
  phrasePriority,
  type Reference,
  snapshotReferences,
} from "./references";
import type { Snapshot, SnapshotPullRequest } from "./snapshot-schema";
import { strippableBranch, strippableTitle } from "./strip";

const MAX_TARGETS = 5;

export interface SourcePlan {
  readonly references: readonly Reference[];
  readonly source: SnapshotPullRequest;
  readonly targets: readonly SnapshotPullRequest[];
}

const rank = ({ phrase, visible }: Reference) =>
  (visible ? 0 : phrasePriority.length) + phrasePriority.indexOf(phrase);

const byRank = (left: Reference, right: Reference) =>
  rank(left) - rank(right) || left.to - right.to;

const selectable = ({ headRef, title }: SnapshotPullRequest) =>
  strippableBranch(headRef) && strippableTitle(title);

export const planSources = (snapshot: Snapshot): SourcePlan[] => {
  const prs = new Map(snapshot.pullRequests.map((pr) => [pr.number, pr]));
  const grouped = Map.groupBy(snapshotReferences(snapshot), ({ from }) => from);
  const claimed = new Set<number>();
  const plans: SourcePlan[] = [];
  for (const from of [...grouped.keys()].sort((a, b) => a - b)) {
    const references = (grouped.get(from) ?? []).toSorted(byRank);
    const targets = references.flatMap(({ to }) => prs.get(to) ?? []);
    const source = prs.get(from);
    const usable =
      source &&
      targets.length > 0 &&
      targets.length <= MAX_TARGETS &&
      targets.every(selectable) &&
      !references.some(({ to }) => claimed.has(to));
    if (usable) {
      claimed.add(from);
      for (const { to } of references) {
        claimed.add(to);
      }
      plans.push({ source, targets, references });
    }
  }
  return plans;
};
