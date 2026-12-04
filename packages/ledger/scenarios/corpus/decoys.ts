import { at, timelineProbe } from "./delivery";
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
const engineer = 54_883;
const personId = "per_invite_rory";
const prTitle = "Stop resending an expired invite";
const prBody = `Fixes ${ticket.url}. Reject retries after the invite expires.`;
const workItems = [[ticket.subject, pr.subject], [otherRepoPr.subject]];

export const decoys: Scenario = {
  id: "d-decoys",
  title:
    "Same title and number elsewhere, a passing mention, and an explicit revert",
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
    pullRequest("invite-pr", pr, {
      occurredAt: at(9, "09:00"),
      user: engineer,
      title: prTitle,
      body: prBody,
    }),
    pullRequest("devkit-invite-pr", otherRepoPr, {
      occurredAt: at(9, "10:06"),
      title: prTitle,
      body: "For the local-only mail sandbox: suppress repeats when fixtures use old invitation timestamps.",
    }),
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
  ],
};
