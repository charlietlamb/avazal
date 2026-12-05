import type { Corpus } from "../../corpus";
import { corpusOf, cutOf } from "./corpus";
import { loadSnapshot } from "./snapshot";
import type { Snapshot } from "./snapshot-schema";

export type AvazalSplit = "dev" | "test";

const inSplitOf = (split: AvazalSplit, cut: string) => (createdAt: string) =>
  createdAt < cut === (split === "dev");

const visibleBy = (split: AvazalSplit, cut: string) => {
  const inSplit = inSplitOf(split, cut);
  return <T extends { readonly createdAt: string }>(items: readonly T[]) =>
    items.filter(({ createdAt }) => inSplit(createdAt));
};

const settled = (split: AvazalSplit, cut: string, at: string | null) =>
  at !== null && (split === "test" || at < cut) ? at : null;

const splitSnapshot = (
  snapshot: Snapshot,
  split: AvazalSplit,
  cut: string
): Snapshot => {
  const inSplit = inSplitOf(split, cut);
  const within = visibleBy(split, cut);
  return {
    ...snapshot,
    issues: snapshot.issues
      .filter(({ createdAt }) => inSplit(createdAt))
      .map((issue) => ({
        ...issue,
        closedAt: settled(split, cut, issue.closedAt),
        comments: within(issue.comments),
      })),
    pullRequests: snapshot.pullRequests
      .filter(({ createdAt }) => inSplit(createdAt))
      .map((pr) => {
        const mergedAt = settled(split, cut, pr.mergedAt);
        return {
          ...pr,
          closedAt: settled(split, cut, pr.closedAt),
          mergedAt,
          mergeCommit: mergedAt ? pr.mergeCommit : null,
          comments: within(pr.comments),
          crossRefs: within(pr.crossRefs),
          commits: pr.commits.filter(({ authoredDate }) =>
            inSplit(authoredDate)
          ),
        };
      }),
  };
};

export const avazalSplitCorpus = (split: AvazalSplit): Promise<Corpus> => {
  const snapshot = loadSnapshot();
  const cut = cutOf(snapshot);
  return Promise.resolve(
    corpusOf(splitSnapshot(snapshot, split, cut), () => split)
  );
};
