import type {
  ChainWhen,
  DeploymentEvent,
  GithubRepositoryId,
  IssueEvent,
  LedgerGithubWhen,
  PullRequestEvent,
} from "./github-when";
import { picked, type Selection } from "./selection";

export interface EventWords {
  readonly label: string;
  readonly phrase: string;
  readonly short: string;
}

export const PULL_REQUEST_WORDS: Readonly<
  Record<PullRequestEvent, EventWords>
> = {
  opened: { label: "Opened", phrase: "is opened", short: "opened" },
  reopened: { label: "Reopened", phrase: "is reopened", short: "reopened" },
  drafted: {
    label: "Converted to draft",
    phrase: "is converted to draft",
    short: "drafted",
  },
  pushed: {
    label: "New commits pushed",
    phrase: "gets new commits",
    short: "pushed",
  },
  ready: {
    label: "Ready for review",
    phrase: "is ready for review",
    short: "ready",
  },
  review_requested: {
    label: "Review requested",
    phrase: "gets a review request",
    short: "review requested",
  },
  approved: { label: "Approved", phrase: "is approved", short: "approved" },
  changes_requested: {
    label: "Changes requested",
    phrase: "gets changes requested",
    short: "changes requested",
  },
  commented: {
    label: "Commented",
    phrase: "gets a comment",
    short: "commented",
  },
  merged: { label: "Merged", phrase: "is merged", short: "merged" },
  closed: {
    label: "Closed without merging",
    phrase: "is closed unmerged",
    short: "closed",
  },
};

export const ISSUE_WORDS: Readonly<Record<IssueEvent, EventWords>> = {
  opened: { label: "Opened", phrase: "is opened", short: "opened" },
  commented: {
    label: "Commented",
    phrase: "gets a comment",
    short: "commented",
  },
  labeled: { label: "Labeled", phrase: "is labeled", short: "labeled" },
  assigned: { label: "Assigned", phrase: "is assigned", short: "assigned" },
  closed: { label: "Closed", phrase: "is closed", short: "closed" },
  reopened: { label: "Reopened", phrase: "is reopened", short: "reopened" },
};

export const DEPLOYMENT_WORDS: Readonly<Record<DeploymentEvent, EventWords>> = {
  production: {
    label: "Deployed to production",
    phrase: "reaches production",
    short: "production",
  },
  preview: {
    label: "Deployed to a preview",
    phrase: "reaches a preview",
    short: "preview",
  },
};

export const pickedShort = <A extends string>(
  selection: Selection<A>,
  words: Readonly<Record<A, EventWords>>
) => {
  const text = picked(selection)
    .map((value) => words[value].short)
    .join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
};

export const listed = (words: readonly string[], joiner = "and") =>
  words.length <= 1
    ? (words[0] ?? "")
    : `${words.slice(0, -1).join(", ")} ${joiner} ${words.at(-1)}`;

export const pickedLabels = <A extends string>(
  selection: Selection<A>,
  words: Readonly<Record<A, EventWords>>
) => picked(selection).map((value) => words[value].label);

export const pickedPhrases = <A extends string>(
  selection: Selection<A>,
  words: Readonly<Record<A, EventWords>>
) => picked(selection).map((value) => words[value].phrase);

const familyClause = <A extends string>(
  noun: string,
  selection: Selection<A> | undefined,
  words: Readonly<Record<A, EventWords>>
) => {
  if (selection === undefined) {
    return [];
  }
  return selection._tag === "Any"
    ? [`there's ${noun} activity`]
    : [`a ${noun} ${listed(pickedPhrases(selection, words), "or")}`];
};

const chainClause = (chain: ChainWhen | undefined) => {
  const labels = chain === undefined ? [] : picked(chain.linearLabels);
  return labels.length === 0
    ? ""
    : ` for a chain with a Linear ticket labeled ${listed(labels, "or")}`;
};

export const githubClause = (
  source: LedgerGithubWhen,
  repositoryName: (id: GithubRepositoryId) => string
) => {
  const repositories = picked(source.repositories).map(repositoryName);
  const branches = picked(source.branches);
  return [
    listed(
      [
        ...familyClause(
          "pull request",
          source.pullRequests,
          PULL_REQUEST_WORDS
        ),
        ...familyClause("issue", source.issues, ISSUE_WORDS),
        ...familyClause("deploy", source.deployments, DEPLOYMENT_WORDS),
      ],
      "or"
    ),
    repositories.length === 0 ? "" : ` in ${listed(repositories, "or")}`,
    branches.length === 0 ? "" : ` on ${listed(branches, "or")}`,
    chainClause(source.chain),
  ].join("");
};
