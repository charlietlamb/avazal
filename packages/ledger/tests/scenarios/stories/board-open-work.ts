import { Effect } from "effect";
import type { Row } from "../catalogue/scenario";
import { openPull, review } from "../harness/github-steps";
import { changesLane, ISSUE_LANE, OPEN_PR_LANE } from "../harness/inbox-view";
import { createIssue, moveIssue } from "../harness/linear-steps";
import { mention, say } from "../harness/slack-steps";
import type { Org } from "../harness/synthetic-org";
import { cast, issues, pulls, REPO } from "../org/cast";

const urgent = `linear:${issues.billing.key}`;
const inProgress = `linear:${issues.search.key}`;
const changes = `github:${REPO}/pull/${pulls.settings.number}`;
const open = `github:${REPO}/pull/${pulls.archive.number}`;

export const boardOpenWork = (org: Org) =>
  Effect.gen(function* () {
    yield* openPull(org, "archive", "charlie", "", { day: 13, hour: 8 });
    yield* openPull(org, "settings", "charlie", "", { day: 13, hour: 9 });
    yield* createIssue(org, "search", "maya", "charlie", { day: 13, hour: 9 });
    yield* createIssue(
      org,
      "billing",
      "maya",
      "charlie",
      { day: 13, hour: 9 },
      1
    );
    yield* moveIssue(org, "billing", "maya", "started", { day: 13, hour: 10 });
    yield* review(org, "settings", "dan", "changes_requested", {
      day: 13,
      hour: 11,
    });
    const blocking = yield* say(
      org,
      "maya",
      `${mention("charlie")} I'm blocked until I have the office access list. Can you send it?`,
      { in: "eng", at: { day: 13, hour: 12 } }
    );
    yield* moveIssue(org, "search", "maya", "started", { day: 13, hour: 13 });
    return {
      urgent,
      inProgress,
      changes,
      open,
      blocking: blocking.subject,
    };
  });

export const boardOpenWorkRows = (
  roots: Effect.Effect.Success<ReturnType<typeof boardOpenWork>>
) =>
  ({
    actionable: [
      {
        root: roots.inProgress,
        reason: "issue",
        shownAs: "decide",
        action: "inProgressIssue",
        chain: issues.search.key,
        cause: "asked linear.issue.moved",
        lane: ISSUE_LANE,
      },
      {
        root: roots.blocking,
        reason: "mention",
        shownAs: "reply",
        action: "blocking",
        cause: "asked slack.message.posted",
      },
      {
        root: roots.changes,
        reason: "pr",
        shownAs: "decide",
        action: "changesRequested",
        chain: `core#${pulls.settings.number}`,
        cause: "asked github.review.changes_requested",
        lane: changesLane(`github:user:${cast.dan.github}`),
      },
      {
        root: roots.urgent,
        reason: "issue",
        shownAs: "decide",
        action: "urgentIssue",
        chain: issues.billing.key,
        cause: "asked linear.issue.moved",
        lane: ISSUE_LANE,
      },
    ],
    passive: {
      root: roots.open,
      reason: "pr",
      shownAs: "decide",
      action: "openPr",
      chain: `core#${pulls.archive.number}`,
      cause: "asked github.pull_request.opened",
      lane: OPEN_PR_LANE,
    },
  }) satisfies { actionable: readonly Row[]; passive: Row };
