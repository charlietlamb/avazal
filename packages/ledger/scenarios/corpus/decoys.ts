import { at, deliver, timelineProbe } from "./delivery";
import { pull, pullRequest } from "./github";
import { issue, linearIssue } from "./linear";
import type { Scenario } from "./scenario";
import { slackMessage, thread } from "./slack";

const repo = "orchid-labs/identity";
const ticket = issue("IDN-883", 883);
const pr = pull(repo, 54);
const otherRepoPr = pull("orchid-labs/devkit", 54);
const revert = pull(repo, 60);
const passive = thread("C08RANDOM00", at(9, "10:17"));
const queueThread = thread("C08RANDOM00", at(9, "10:20"));
const branch = "invite-retry";
const branchSession = "agent:synthetic-invite-branch";
const engineer = 54_883;
const personId = "per_invite_rory";
const prTitle = "Stop resending an expired invite";
const prBody = `Fixes ${ticket.url}. Reject retries after the invite expires.`;
const workItems = [[ticket.subject, pr.subject], [otherRepoPr.subject]];

const onBranch = (delivery: ReturnType<typeof pullRequest>) => {
  const { input, webhook } = delivery;
  const payload = webhook?.payload.pull_request;
  if (!(webhook && payload && typeof payload === "object")) {
    throw new Error("Expected a pull request webhook");
  }
  return {
    ...delivery,
    input: { ...input, data: { ...input.data, headRef: branch } },
    webhook: {
      ...webhook,
      payload: {
        ...webhook.payload,
        pull_request: { ...payload, head: { ref: branch } },
      },
    },
  };
};

const commitOnBranch = (
  id: string,
  repository: string,
  sha: string,
  title: string,
  time: string
) =>
  deliver(id, "github", {
    type: "github.commit.pushed",
    subject: `github:${repository}/commit/${sha}`,
    occurredAt: at(9, time),
    actor: "github:user:27610",
    title,
    data: { branch, sha },
  });

const devkitCommit = commitOnBranch(
  "devkit-branch-commit",
  otherRepoPr.repo,
  "a".repeat(40),
  "Suppress stale fixture mail in the local sandbox",
  "10:24"
);
const recycledBranchCommit = commitOnBranch(
  "recycled-branch-commit",
  repo,
  "b".repeat(40),
  "Refresh logo assets on a recycled branch for an independent test build",
  "10:25"
);

export const decoys: Scenario = {
  id: "d-decoys",
  title: "Ambiguous PR numbers and branches, a passing mention, and a revert",
  members: [
    {
      personId,
      displayName: "Rory Quinn",
      actorKeys: [`github:user:${engineer}`],
      verifiedEmails: [],
    },
  ],
  steps: [
    linearIssue("invite-ticket", ticket, {
      occurredAt: at(9, "07:50"),
      title: "Expired invite retry sends mail to a stale recipient",
      description:
        "Disable the production retry path after an invitation is no longer valid.",
    }),
    onBranch(
      pullRequest("invite-pr", pr, {
        occurredAt: at(9, "09:00"),
        user: engineer,
        title: prTitle,
        body: prBody,
      })
    ),
    onBranch(
      pullRequest("devkit-invite-pr", otherRepoPr, {
        occurredAt: at(9, "10:06"),
        title: prTitle,
        body: "For the local-only mail sandbox: suppress repeats when fixtures use old invitation timestamps.",
      })
    ),
    slackMessage("coffee-cart-thread", passive, {
      occurredAt: at(9, "10:17"),
      title: "Coffee cart on Friday",
      text: `The Friday coffee cart closes at 3. Unrelated: ${pr.url} is the review link someone left on the whiteboard.`,
    }),
    pullRequest("invite-merged", pr, {
      action: "closed",
      occurredAt: at(9, "13:25"),
      user: engineer,
      title: prTitle,
      body: prBody,
    }),
    {
      kind: "checkpoint",
      id: "specific-repo-and-passive-mention",
      expect: {
        workItems,
        links: [
          {
            from: passive.subject,
            to: pr.subject,
            rel: "mentions",
            tier: "extracted",
          },
          {
            from: passive.subject,
            to: pr.subject,
            rel: "discusses",
            tier: "absent",
          },
          {
            from: passive.subject,
            to: otherRepoPr.subject,
            rel: "mentions",
            tier: "absent",
          },
          {
            from: otherRepoPr.subject,
            to: ticket.subject,
            rel: "fixes",
            tier: "absent",
          },
        ],
        chains: [
          {
            ref: ticket.subject,
            subjects: [ticket.subject, pr.subject],
            excludeSubjects: [otherRepoPr.subject, passive.subject],
          },
        ],
        searches: [
          {
            query: "resending expired invite",
            subjects: [pr.subject, otherRepoPr.subject],
            excludeSubjects: [passive.subject],
          },
        ],
        fired: [],
      },
    },
    pullRequest("revert-invite-opened", revert, {
      occurredAt: at(10, "08:10"),
      user: engineer,
      title: `Revert "${prTitle}"`,
      body: `Reverts ${pr.url}. A separate rollout is needed before we reintroduce this behavior.`,
    }),
    pullRequest("revert-invite-merged", revert, {
      action: "closed",
      occurredAt: at(10, "08:30"),
      user: engineer,
      title: `Revert "${prTitle}"`,
      body: `Reverts ${pr.url}.`,
    }),
    {
      kind: "checkpoint",
      id: "revert-is-not-another-fix",
      expect: {
        workItems: [...workItems, [revert.subject]],
        chains: [
          {
            ref: revert.subject,
            subjects: [revert.subject, pr.subject],
            excludeSubjects: [otherRepoPr.subject, passive.subject],
          },
        ],
        people: [{ query: "Rory Quinn", personIds: [personId] }],
        links: [
          {
            from: revert.subject,
            to: pr.subject,
            rel: "reverts",
            tier: "extracted",
          },
          {
            from: revert.subject,
            to: ticket.subject,
            rel: "fixes",
            tier: "absent",
          },
        ],
        fired: [],
      },
    },
    timelineProbe("invite-owner-activity", personId, [
      revert.subject,
      pr.subject,
    ]),
    slackMessage("support-queue-number", queueThread, {
      occurredAt: at(9, "10:20"),
      title: "Support queue handoff",
      text: "Queue item #54 is a request for a duplicate receipt.",
    }),
    devkitCommit,
    recycledBranchCommit,
    deliver("repo-less-branch-session", "agent", {
      type: "agent.session.completed",
      subject: branchSession,
      occurredAt: at(9, "10:26"),
      actor: "agent:bot:mirage",
      title: "Check sandbox formatting from a branch-only checkout",
      data: { branch },
    }),
    {
      kind: "checkpoint",
      id: "numbers-and-branches-need-context",
      expect: {
        links: [
          ...[pr, otherRepoPr].flatMap(({ subject }) => [
            {
              from: queueThread.subject,
              to: subject,
              rel: "mentions",
              tier: "absent" as const,
            },
            {
              from: branchSession,
              to: subject,
              rel: "implements",
              tier: "absent" as const,
            },
          ]),
          {
            from: devkitCommit.input.subject,
            to: otherRepoPr.subject,
            rel: "child_of",
            tier: "extracted",
          },
          {
            from: devkitCommit.input.subject,
            to: pr.subject,
            rel: "child_of",
            tier: "absent",
          },
          {
            from: recycledBranchCommit.input.subject,
            to: pr.subject,
            rel: "child_of",
            tier: "absent",
          },
        ],
      },
    },
  ],
};
