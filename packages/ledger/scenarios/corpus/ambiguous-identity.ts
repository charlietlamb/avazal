import { at } from "./delivery";
import { pull, pullRequest } from "./github";
import { issue, linearIssue } from "./linear";
import type { Scenario } from "./scenario";
import { slackMessage, thread } from "./slack";

const user = 91_831;
const githubActor = `github:user:${user}`;
const linearUser = "20000000-0000-4000-8000-000000000038";
const linearActor = `linear:user:${linearUser}`;
const slackUser = "U08MINASPT";
const slackActor = `slack:user:${slackUser}`;
const platformMina = "per_mina_platform";
const supportMina = "per_mina_support";
const displayName = "Mina Reed";
const pr = pull("orchid-labs/platform", 633);
const ticket = issue("SUP-920", 920);
const discussion = thread("C08SUPPORT0", at(18, "11:40"));
const identities = [
  { actorKey: githubActor, personId: platformMina },
  { actorKey: linearActor, personId: supportMina },
];
const people = [{ query: displayName, personIds: [platformMina, supportMina] }];

export const ambiguousIdentity: Scenario = {
  id: "f-ambiguous-identity",
  title: "Two people share a name; human correction resolves the Slack account",
  members: [
    {
      personId: platformMina,
      displayName,
      actorKeys: [githubActor],
      verifiedEmails: ["mina.platform@example.test"],
    },
    {
      personId: supportMina,
      displayName,
      actorKeys: [linearActor],
      verifiedEmails: ["mina.support@example.test"],
    },
  ],
  steps: [
    pullRequest("platform-mina-pr", pr, {
      occurredAt: at(18, "09:00"),
      title: "Switch the platform queue to leases",
      body: "Exercise rolling restarts on sandbox workers.",
      user,
    }),
    linearIssue("support-mina-ticket", ticket, {
      occurredAt: at(18, "09:30"),
      title: "Write the returns desk handoff",
      description: "Document how to route parcels with a missing label.",
      userId: linearUser,
      displayName,
    }),
    slackMessage("unknown-mina-message", discussion, {
      occurredAt: at(18, "11:40"),
      title: "Check the handoff draft",
      text: "Does anyone have time to review my handoff notes before Friday?",
      user: slackUser,
      displayName,
    }),
    {
      kind: "checkpoint",
      id: "slack-mina-needs-disambiguation",
      expect: {
        workItems: [[pr.subject], [ticket.subject]],
        people: [...people, { query: slackActor, personIds: [] }],
        chains: [
          {
            ref: pr.subject,
            subjects: [pr.subject],
            excludeSubjects: [ticket.subject, discussion.subject],
          },
        ],
        identities: [
          ...identities,
          {
            actorKey: slackActor,
            personId: null,
            candidates: [platformMina, supportMina],
          },
        ],
        fired: [],
      },
    },
    {
      kind: "page",
      id: "support-before-correction",
      view: "timeline",
      personId: supportMina,
      limit: 10,
      expect: { subjects: [ticket.subject], hasMore: false },
    },
    {
      kind: "correct-identity",
      id: "support-mina-confirms-slack-account",
      actorKey: slackActor,
      personId: supportMina,
    },
    {
      kind: "checkpoint",
      id: "both-minas-stay-distinct",
      expect: {
        workItems: [[pr.subject], [ticket.subject]],
        people: [...people, { query: slackActor, personIds: [supportMina] }],
        searches: [
          {
            query: "handoff",
            subjects: [ticket.subject, discussion.subject],
            excludeSubjects: [pr.subject],
          },
        ],
        identities: [
          ...identities,
          { actorKey: slackActor, personId: supportMina },
        ],
        fired: [],
      },
    },
    {
      kind: "page",
      id: "support-after-correction",
      view: "timeline",
      personId: supportMina,
      limit: 10,
      expect: {
        subjects: [discussion.subject, ticket.subject],
        hasMore: false,
      },
    },
    {
      kind: "page",
      id: "platform-after-correction",
      view: "timeline",
      personId: platformMina,
      limit: 10,
      expect: { subjects: [pr.subject], hasMore: false },
    },
  ],
};
