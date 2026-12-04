import { at, deliver, timelineProbe } from "./delivery";
import { pull, pullRequest } from "./github";
import { issue, linearIssue } from "./linear";
import type { Scenario } from "./scenario";
import { slackMessage, thread } from "./slack";

const ticket = issue("OPS-728", 728);
const storage = pull("orchid-labs/warehouse", 107);
const backfill = pull("orchid-labs/warehouse", 126);
const cleanup = pull("orchid-labs/warehouse", 181);
const design = thread("C08WAREHOUS", at(4, "15:15"));
const rollout = thread("C08ONCALL00", at(23, "10:45"));
const sessionSubject = "agent:mirage-backfill-728";
const sessionUrl = "https://agent.example.test/sessions/mirage-backfill-728";
const engineer = 38_174;
const personId = "per_inventory_ellis";
const usage = { inputTokens: 46_921, outputTokens: 8920, tokenCostUsd: 0.38 };
const ticketDetails = {
  title: "Retire the legacy inventory reservation table",
  description:
    "Add compatible writes, move old reservations, then remove the legacy reader.",
};

export const longRunningWork: Scenario = {
  id: "b-long-running-work",
  title: "Three PRs and two discussions stay with a ticket over four weeks",
  members: [
    {
      personId,
      displayName: "Ellis Park",
      actorKeys: [`github:user:${engineer}`],
      verifiedEmails: [],
    },
  ],
  steps: [
    linearIssue("reservation-ticket", ticket, {
      occurredAt: at(1, "08:00"),
      ...ticketDetails,
    }),
    pullRequest("reservation-dual-write", storage, {
      occurredAt: at(4, "14:35"),
      user: engineer,
      title: "Write reservations to both inventory tables",
      body: `Part of ${ticket.url}. Keep the legacy reader active during the migration.`,
    }),
    slackMessage("reservation-design-thread", design, {
      occurredAt: at(4, "15:15"),
      title: "Review dual-write behavior",
      text: `Design review for ${storage.url}: how should we handle retries after only one write succeeds?`,
    }),
    {
      kind: "checkpoint",
      id: "reservation-first-phase",
      expect: {
        workItems: [[ticket.subject, storage.subject, design.subject]],
        chains: [
          {
            ref: storage.subject,
            subjects: [storage.subject, ticket.subject, design.subject],
          },
        ],
        fired: [],
      },
    },
    pullRequest("reservation-dual-write-merged", storage, {
      action: "closed",
      occurredAt: at(8, "13:18"),
      user: engineer,
      title: "Write reservations to both inventory tables",
      body: `Part of ${ticket.url}. Leave the legacy reader active.`,
    }),
    deliver("reservation-agent-session", "agent", {
      type: "agent.session.completed",
      subject: sessionSubject,
      occurredAt: at(12, "16:04"),
      actor: "agent:bot:mirage",
      title: "Backfill reservations into inventory v2",
      text: "Ran the dry-run on a scrubbed fixture. Opened the compatibility migration for review.",
      url: sessionUrl,
      data: {
        model: "mirage-small",
        harness: "mirage",
        openedPullRequest: backfill.url,
        ...usage,
      },
      refs: [{ to: ticket.subject, rel: "for" }],
    }),
    pullRequest("reservation-backfill", backfill, {
      occurredAt: at(12, "16:05"),
      user: engineer,
      title: "Backfill existing reservations in batches",
      body: `Part of ${ticket.url}. Opened by the automated migration session: ${sessionUrl}.`,
    }),
    slackMessage("reservation-rollout-thread", rollout, {
      occurredAt: at(23, "10:45"),
      title: "Schedule the reservation cutover",
      text: `Rollout review for ${backfill.url}: the readback window is one week before we disable fallbacks.`,
    }),
    pullRequest("reservation-backfill-merged", backfill, {
      action: "closed",
      occurredAt: at(24, "11:40"),
      user: engineer,
      title: "Backfill existing reservations in batches",
      body: `Part of ${ticket.url}. Opened by the migration session: ${sessionUrl}.`,
    }),
    pullRequest("reservation-cleanup", cleanup, {
      occurredAt: at(27, "09:22"),
      user: engineer,
      title: "Remove the old inventory reservation reader",
      body: `Fixes ${ticket.url}. The backfill finished and the new table has been the only writer for seven days.`,
    }),
    pullRequest("reservation-merged", cleanup, {
      action: "closed",
      occurredAt: at(28, "11:00"),
      user: engineer,
      title: "Remove the old inventory reservation reader",
      body: `Fixes ${ticket.url}. The old inventory reader is no longer needed.`,
    }),
    linearIssue("reservation-done", ticket, {
      occurredAt: at(28, "11:20"),
      status: "done",
      ...ticketDetails,
    }),
    {
      kind: "checkpoint",
      id: "complete-reservation-work",
      expect: {
        workItems: [
          [
            ticket.subject,
            storage.subject,
            backfill.subject,
            cleanup.subject,
            design.subject,
            rollout.subject,
            sessionSubject,
          ],
        ],
        links: [
          {
            from: backfill.subject,
            to: sessionSubject,
            rel: "from",
            tier: "extracted",
          },
          {
            from: sessionSubject,
            to: ticket.subject,
            rel: "for",
            tier: "asserted",
          },
        ],
        chains: [
          {
            ref: ticket.subject,
            subjects: [
              ticket.subject,
              storage.subject,
              backfill.subject,
              cleanup.subject,
              design.subject,
              rollout.subject,
              sessionSubject,
            ],
          },
        ],
        people: [{ query: `github:user:${engineer}`, personIds: [personId] }],
        searches: [
          {
            query: "readback window",
            subjects: [rollout.subject],
            excludeSubjects: [design.subject],
          },
        ],
        agentRuns: [{ subject: sessionSubject, ...usage }],
        fired: [],
      },
    },
    timelineProbe("reservation-engineer-activity", personId, [
      cleanup.subject,
      backfill.subject,
      storage.subject,
    ]),
  ],
};
