import { at, timelineProbe } from "./delivery";
import { pull, pullRequest } from "./github";
import { issue, linearIssue } from "./linear";
import type { Scenario } from "./scenario";
import { slackMessage, thread } from "./slack";

const pr = pull("orchid-labs/fulfillment", 302);
const ticket = issue("FUL-409", 409);
const discussion = thread("C08DISPATCH", at(16, "10:22"));
const slackUser = "U08DANIFUL";
const personId = "per_fulfillment_dani";
const relation = { from: discussion.subject, to: pr.subject, rel: "discusses" };
const prDetails = {
  title: "Reuse the last delivery location for replacement orders",
  body: `Fixes ${ticket.url}. Seed the shipment form from the destination on the original purchase.`,
};

export const paraphrase: Scenario = {
  id: "e-paraphrase",
  title:
    "An identifier-free paraphrase is suggestible but cannot fire a trigger",
  members: [
    {
      personId,
      displayName: "Dani Sanz",
      actorKeys: [`slack:user:${slackUser}`],
      verifiedEmails: [],
    },
  ],
  triggers: [
    {
      id: "discussed-change-merged",
      eventType: "github.pull_request.merged",
      subject: pr.subject,
      requires: [relation],
    },
  ],
  steps: [
    linearIssue("replacement-ticket", ticket, {
      occurredAt: at(15, "11:00"),
      title: "Remember the destination for reshipments",
      description: "Seed replacement forms from the first order.",
    }),
    pullRequest("replacement-pr", pr, {
      occurredAt: at(16, "08:42"),
      ...prDetails,
    }),
    slackMessage("lost-box-discussion", discussion, {
      occurredAt: at(16, "10:22"),
      user: slackUser,
      title: "Fewer keystrokes at the service desk",
      text: "When we're sending another box because the first got lost, folks should see where it went last time instead of typing the street again.",
    }),
    {
      kind: "checkpoint",
      id: "paraphrase-suggested-before-merge",
      expect: { links: [{ ...relation, tier: "inferred" }], fired: [] },
    },
    pullRequest("replacement-merged", pr, {
      action: "closed",
      occurredAt: at(16, "12:40"),
      ...prDetails,
    }),
    {
      kind: "checkpoint",
      id: "paraphrase-stays-unconfirmed",
      expect: {
        links: [{ ...relation, tier: "inferred" }],
        workItems: [[ticket.subject, pr.subject]],
        chains: [
          {
            ref: pr.subject,
            subjects: [pr.subject, ticket.subject],
            excludeSubjects: [discussion.subject],
          },
        ],
        people: [{ query: "Dani Sanz", personIds: [personId] }],
        searches: [{ query: "keystrokes", subjects: [discussion.subject] }],
        fired: [],
      },
    },
    timelineProbe("service-desk-author-activity", personId, [
      discussion.subject,
    ]),
  ],
};
