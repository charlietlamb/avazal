import { at } from "./delivery";
import { deployment, pull, pullRequest } from "./github";
import { issue, linearIssue } from "./linear";
import type { Scenario } from "./scenario";

const repo = "orchid-labs/dispatch";
const pr = pull(repo, 204);
const ticket = issue("DSP-311", 311);
const personId = "per_dispatch_sam";
const githubUser = 24_091;
const linearUser = "20000000-0000-4000-8000-000000000091";
const fixes = { from: pr.subject, to: ticket.subject, rel: "fixes" };
const trigger = "dispatch-ticket-shipped";
const release = deployment(
  "dispatch-release-first",
  repo,
  910,
  at(21, "11:00"),
  [pr]
);
const firstFire = [{ trigger, delivery: release.id }];

export const deliveryCorrections: Scenario = {
  id: "g-delivery-corrections",
  title:
    "Late delivery resolves a link; duplicate and post-fire retraction do not refire",
  members: [
    {
      personId,
      displayName: "Sam Vega",
      actorKeys: [`github:user:${githubUser}`, `linear:user:${linearUser}`],
      verifiedEmails: [],
    },
  ],
  triggers: [
    {
      id: trigger,
      eventType: "github.deployment.succeeded",
      requires: [fixes],
    },
  ],
  steps: [
    pullRequest("dispatch-pr-arrives-first", pr, {
      action: "closed",
      occurredAt: at(21, "09:20"),
      user: githubUser,
      title: "Read the depot cutoff in the dispatch timezone",
      body: `Fixes ${ticket.url}. Preserve cutoff times when a depot changes offset.`,
    }),
    {
      kind: "checkpoint",
      id: "dispatch-ticket-not-yet-delivered",
      expect: {
        workItems: [[pr.subject]],
        chains: [
          {
            ref: pr.subject,
            subjects: [pr.subject],
            excludeSubjects: [ticket.subject],
          },
        ],
        fired: [],
      },
    },
    linearIssue("dispatch-late-ticket", ticket, {
      occurredAt: at(20, "08:10"),
      userId: linearUser,
      title: "Dispatch windows use UTC instead of depot time",
      description: "Customer pickup slips by one hour after an offset change.",
    }),
    {
      kind: "page",
      id: "late-arrival-sorts-by-occurrence",
      view: "timeline",
      personId,
      limit: 10,
      expect: { subjects: [pr.subject, ticket.subject], hasMore: false },
    },
    {
      kind: "correct-link",
      id: "dispatch-link-confirmed",
      action: "confirm",
      ...fixes,
    },
    release,
    {
      kind: "checkpoint",
      id: "dispatch-trigger-first-fire",
      expect: {
        workItems: [[ticket.subject, pr.subject]],
        links: [{ ...fixes, tier: "confirmed" }],
        chains: [
          {
            ref: release.input.subject,
            subjects: [release.input.subject, pr.subject, ticket.subject],
          },
        ],
        fired: firstFire,
      },
    },
    { ...release, id: "dispatch-release-retry", expected: "duplicate" },
    {
      kind: "checkpoint",
      id: "provider-retry-does-not-fire",
      expect: { fired: firstFire },
    },
    {
      kind: "correct-link",
      id: "dispatch-link-retracted",
      action: "retract",
      ...fixes,
    },
    deployment(
      "dispatch-release-after-retraction",
      repo,
      911,
      at(21, "14:00"),
      [pr]
    ),
    {
      kind: "checkpoint",
      id: "dispatch-history-kept-no-new-fire",
      expect: {
        links: [{ ...fixes, tier: "absent" }],
        workItems: [[pr.subject], [ticket.subject]],
        chains: [
          {
            ref: ticket.subject,
            subjects: [ticket.subject],
            excludeSubjects: [pr.subject, release.input.subject],
          },
        ],
        people: [{ query: `linear:user:${linearUser}`, personIds: [personId] }],
        searches: [
          {
            query: "depot cutoff",
            subjects: [pr.subject],
            excludeSubjects: [ticket.subject],
          },
        ],
        fired: firstFire,
      },
    },
  ],
};
