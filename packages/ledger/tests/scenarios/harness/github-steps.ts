import { Effect } from "effect";
import type { Pull, Who } from "../org/cast";
import {
  deploymentStatus,
  type PullFacts,
  pullAction,
  reviewSubmitted,
  type Sender,
} from "../org/github-events";
import type { Org } from "./synthetic-org";
import { isoAt, type When } from "./timeline";

const receive = (org: Org, event: string, body: unknown) => {
  org.tick.value += 1;
  const guid = `0f1e2d3c-0000-4000-8000-${String(org.tick.value).padStart(12, "0")}`;
  return org.transport.github(event, body, guid);
};

const factsOf = (org: Org, pull: Pull) => {
  const facts = org.pulls.get(pull);
  if (facts === undefined) {
    throw new Error(`${pull} was never opened`);
  }
  return facts;
};

const act = (
  org: Org,
  pull: Pull,
  action: string,
  by: Sender,
  at: When,
  change: Partial<PullFacts> = {},
  reviewer?: Who
) => {
  const facts = { ...factsOf(org, pull), ...change };
  org.pulls.set(pull, facts);
  return receive(
    org,
    "pull_request",
    pullAction(action, pull, facts, by, isoAt(org.start, at), reviewer)
  );
};

export const openPull = (
  org: Org,
  pull: Pull,
  author: Who,
  body: string,
  at: When,
  branch?: string
) => {
  org.pulls.set(pull, {
    author,
    body,
    reviewers: [],
    state: "open",
    ...(branch === undefined ? {} : { branch }),
  });
  return act(org, pull, "opened", author, at);
};

export const requestReview = (
  org: Org,
  pull: Pull,
  by: Who,
  reviewer: Who,
  at: When
) =>
  act(
    org,
    pull,
    "review_requested",
    by,
    at,
    { reviewers: [...factsOf(org, pull).reviewers, reviewer] },
    reviewer
  );

export const unrequestReview = (
  org: Org,
  pull: Pull,
  by: Who,
  reviewer: Who,
  at: When
) =>
  act(
    org,
    pull,
    "review_request_removed",
    by,
    at,
    {
      reviewers: factsOf(org, pull).reviewers.filter((who) => who !== reviewer),
    },
    reviewer
  );

export const review = (
  org: Org,
  pull: Pull,
  by: Who,
  state: "approved" | "changes_requested" | "commented",
  at: When
) => {
  org.tick.value += 1;
  return receive(
    org,
    "pull_request_review",
    reviewSubmitted(
      pull,
      factsOf(org, pull),
      by,
      state,
      9000 + org.tick.value,
      isoAt(org.start, at)
    )
  );
};

export const merge = (org: Org, pull: Pull, by: Sender, at: When) =>
  act(org, pull, "closed", by, at, { state: "merged" });

export const close = (org: Org, pull: Pull, by: Who, at: When) =>
  act(org, pull, "closed", by, at, { state: "closed" });

export const reopen = (org: Org, pull: Pull, by: Who, at: When) =>
  act(org, pull, "reopened", by, at, { state: "open" });

export const toDraft = (org: Org, pull: Pull, by: Who, at: When) =>
  act(org, pull, "converted_to_draft", by, at, { draft: true });

export const readyForReview = (org: Org, pull: Pull, by: Who, at: When) =>
  act(org, pull, "ready_for_review", by, at, { draft: false });

export const deploy = (
  org: Org,
  pull: Pull,
  at: When,
  options: {
    readonly state?: Parameters<typeof deploymentStatus>[2];
    readonly environment?: string;
    readonly retry?: boolean;
  } = {}
) =>
  Effect.gen(function* () {
    org.tick.value += 1;
    const body = deploymentStatus(
      pull,
      700 + org.tick.value,
      options.state ?? "success",
      isoAt(org.start, at),
      options.environment
    );
    yield* receive(org, "deployment_status", body);
    if (options.retry) {
      yield* receive(org, "deployment_status", body);
    }
  });
