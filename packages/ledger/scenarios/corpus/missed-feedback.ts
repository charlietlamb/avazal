import { at, timelineProbe } from "./delivery";
import { pull, pullRequest } from "./github";
import { issue, linearIssue } from "./linear";
import type { Scenario } from "./scenario";
import { slackMessage, thread } from "./slack";

const ticket = issue("PAY-614", 614);
const pr = pull("orchid-labs/checkout", 47);
const discussion = thread("C08PAYMENTS", at(2, "09:25"));
const issueText = {
  title: "Let billing operators skip tax calculation on renewals",
  description: "Support invoice adjustments without a new tax calculation.",
};
const change = {
  title: "Add an optional tax bypass in renewal checkout",
  body: `Fixes ${ticket.url}. Shows the proposed tax control on the confirmation page.`,
};
const discussionLink = {
  from: discussion.subject,
  to: pr.subject,
  rel: "discusses",
};
const author = 60_271;
const personId = "per_checkout_noor";
const displayName = "Noor Calder";
const closeTrigger = "unaddressed-checkout-feedback";

export const missedFeedback: Scenario = {
  id: "a-missed-feedback",
  title:
    "A URL-free video caption connects two unanswered asks to a closed item",
  members: [
    {
      personId,
      displayName,
      actorKeys: [`github:user:${author}`, "slack:user:U08DEV210"],
      verifiedEmails: [],
    },
  ],
  triggers: [
    {
      id: closeTrigger,
      eventType: "avazal.work.closed",
      requires: [discussionLink],
    },
  ],
  steps: [
    linearIssue("tax-ticket-created", ticket, {
      occurredAt: at(2, "08:40"),
      ...issueText,
    }),
    pullRequest("tax-pr-opened", pr, {
      occurredAt: at(2, "09:00"),
      user: author,
      ...change,
    }),
    slackMessage("tax-video", discussion, {
      occurredAt: at(2, "09:25"),
      title: "Checkout walkthrough",
      text: "Here's the updated flow; would love another pair of eyes on this.",
      videoCaption: "Optional tax bypass in renewal checkout",
      user: "U08DEV210",
    }),
    {
      kind: "checkpoint",
      id: "caption-is-the-only-clue",
      expect: {
        links: [{ ...discussionLink, tier: "inferred" }],
        chains: [
          {
            ref: pr.subject,
            subjects: [pr.subject, ticket.subject],
            excludeSubjects: [discussion.subject],
          },
        ],
        workItems: [[ticket.subject, pr.subject]],
        fired: [],
      },
    },
    {
      kind: "correct-link",
      id: "reviewer-confirms-caption-link",
      action: "confirm",
      requiresProposal: true,
      ...discussionLink,
    },
    slackMessage("add-tax-bypass", discussion, {
      occurredAt: at(2, "09:37"),
      title: "Support a tax bypass",
      text: "Can we make it possible to bypass tax entirely for an exempt buyer?",
    }),
    slackMessage("acknowledge-tax-bypass", discussion, {
      occurredAt: at(2, "09:40"),
      title: "Developer reply",
      text: "adding",
      user: "U08DEV210",
    }),
    pullRequest("last-tax-commit", pr, {
      action: "synchronize",
      occurredAt: at(2, "10:12"),
      user: author,
      sha: "f2b283012cd542c31c8708feab1ca8438a5d82ce",
      ...change,
      body: `Fixes ${ticket.url}. The latest commit adds the tax bypass toggle to the confirmation page.`,
    }),
    slackMessage("move-tax-section", discussion, {
      occurredAt: at(2, "10:31"),
      title: "Move the tax control",
      text: "Can we move this into a Tax section on the previous page instead?",
    }),
    slackMessage("prefill-address", discussion, {
      occurredAt: at(2, "10:37"),
      title: "Prefill the buyer address",
      text: "Please prefill that section with the customer's address if we have it.",
    }),
    pullRequest("tax-pr-merged", pr, {
      action: "closed",
      occurredAt: at(2, "11:05"),
      user: author,
      ...change,
      body: `Fixes ${ticket.url}. The bypass toggle is on the confirmation page.`,
    }),
    {
      kind: "checkpoint",
      id: "merged-before-ticket-is-done",
      expect: {
        workItems: [[ticket.subject, pr.subject, discussion.subject]],
        fired: [],
      },
    },
    linearIssue("tax-ticket-done", ticket, {
      occurredAt: at(2, "11:18"),
      status: "done",
      ...issueText,
    }),
    {
      kind: "checkpoint",
      id: "ticket-closed-with-two-open-asks",
      expect: {
        links: [
          { ...discussionLink, tier: "confirmed" },
          {
            from: pr.subject,
            to: ticket.subject,
            rel: "fixes",
            tier: "extracted",
          },
        ],
        workItems: [[ticket.subject, pr.subject, discussion.subject]],
        chains: [
          {
            ref: pr.subject,
            subjects: [pr.subject, ticket.subject, discussion.subject],
          },
        ],
        people: [{ query: displayName, personIds: [personId] }],
        searches: [
          {
            query: "prefill customer's address",
            subjects: [discussion.subject],
            excludeSubjects: [pr.subject, ticket.subject],
          },
        ],
        fired: [{ trigger: closeTrigger, delivery: "tax-ticket-done" }],
        closeAsks: [
          {
            workSubject: ticket.subject,
            delivery: "tax-ticket-done",
            open: ["move-tax-section", "prefill-address"],
          },
        ],
      },
    },
    timelineProbe("checkout-author-activity-at-close", personId, [
      pr.subject,
      discussion.subject,
    ]),
  ],
};
