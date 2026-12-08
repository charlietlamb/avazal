import { createHash } from "node:crypto";
import { cast, type Pull, pulls, REPO, type Who } from "./cast";

type PullState = "open" | "closed" | "merged";

const sha = (seed: string) =>
  createHash("sha1").update(seed).digest("hex").slice(0, 40);

const headSha = (pull: Pull) => sha(`head:${pull}`);
const mergeSha = (pull: Pull) => sha(`merge:${pull}`);

const account = (who: Who) => ({
  login: cast[who].github,
  type: "User",
  avatar_url: `https://avatars.githubusercontent.com/${cast[who].github}`,
});

const bots = {
  vercel: {
    login: "vercel[bot]",
    type: "Bot",
    avatar_url: "https://avatars.githubusercontent.com/in/8329?v=4",
  },
  mergify: {
    login: "mergify[bot]",
    type: "Bot",
    avatar_url: "https://avatars.githubusercontent.com/in/10562?v=4",
  },
};

export type Sender = Who | keyof typeof bots;

const senderOf = (sender: Sender) =>
  sender in bots ? bots[sender as keyof typeof bots] : account(sender as Who);

const repository = { full_name: REPO, name: REPO.split("/")[1] };

const envelope = (sender: Sender) => ({ repository, sender: senderOf(sender) });

export interface PullFacts {
  readonly author: Who;
  readonly body: string;
  readonly branch?: string;
  readonly draft?: boolean;
  readonly reviewers: readonly Who[];
  readonly state: PullState;
}

const pullOf = (pull: Pull, facts: PullFacts, at: string) => ({
  number: pulls[pull].number,
  title: pulls[pull].title,
  html_url: `https://github.com/${REPO}/pull/${pulls[pull].number}`,
  state: facts.state === "open" ? "open" : "closed",
  body: facts.body,
  draft: facts.draft === true,
  merged: facts.state === "merged",
  created_at: at,
  updated_at: at,
  closed_at: facts.state === "open" ? null : at,
  merged_at: facts.state === "merged" ? at : null,
  merge_commit_sha: facts.state === "merged" ? mergeSha(pull) : null,
  user: account(facts.author),
  labels: [],
  requested_reviewers: facts.reviewers.map(account),
  head: { ref: facts.branch ?? `fix/${pull}`, sha: headSha(pull) },
  base: { ref: "main" },
});

export const pullAction = (
  action: string,
  pull: Pull,
  facts: PullFacts,
  sender: Sender,
  at: string,
  reviewer?: Who
) => ({
  action,
  ...envelope(sender),
  pull_request: pullOf(pull, facts, at),
  ...(reviewer === undefined ? {} : { requested_reviewer: account(reviewer) }),
});

export const reviewSubmitted = (
  pull: Pull,
  facts: PullFacts,
  reviewer: Who,
  state: "approved" | "changes_requested" | "commented",
  id: number,
  at: string
) => ({
  action: "submitted",
  ...envelope(reviewer),
  pull_request: pullOf(pull, facts, at),
  review: {
    id,
    state,
    body: state === "approved" ? "Looks good" : "A few notes inline",
    html_url: `https://github.com/${REPO}/pull/${pulls[pull].number}#pullrequestreview-${id}`,
    submitted_at: at,
    commit_id: headSha(pull),
  },
});

export const deploymentStatus = (
  pull: Pull,
  id: number,
  state: "success" | "failure" | "in_progress",
  at: string,
  environment = "Production"
) => ({
  repository,
  sender: senderOf("vercel"),
  deployment: {
    id,
    sha: mergeSha(pull),
    ref: "main",
    environment,
    description: null,
    created_at: at,
  },
  deployment_status: {
    state,
    environment,
    description:
      state === "success" ? "Deployment has completed" : `Deployment ${state}`,
    target_url: `https://core-${mergeSha(pull).slice(0, 9)}-avazal.vercel.app`,
    created_at: at,
  },
});
