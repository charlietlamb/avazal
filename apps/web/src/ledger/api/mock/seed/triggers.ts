import type {
  Trigger,
  TriggerRun,
  TriggerWhen,
} from "@/ledger/api/contract/trigger";
import { at } from "@/ledger/api/mock/clock";
import { charlie, dan, maya, priya } from "@/ledger/api/mock/seed/people";

export const TRIGGER_EVENTS: readonly TriggerWhen[] = [
  {
    id: "vercel.deployment.failed",
    source: "vercel",
    type: "vercel.deployment.failed",
    label: "Deploy failed",
  },
  {
    id: "vercel.deployment.succeeded",
    source: "vercel",
    type: "vercel.deployment.succeeded",
    label: "Deployed to production",
  },
  {
    id: "github.check_run.failed",
    source: "github",
    type: "github.check_run.failed",
    label: "Check run failed",
  },
  {
    id: "github.pull_request.merged",
    source: "github",
    type: "github.pull_request.merged",
    label: "Pull request merged",
  },
  {
    id: "github.pull_request.review_requested",
    source: "github",
    type: "github.pull_request.review_requested",
    label: "Review requested",
  },
  {
    id: "linear.issue.moved",
    source: "linear",
    type: "linear.issue.moved",
    label: "Issue moved",
  },
  {
    id: "slack.message.posted",
    source: "slack",
    type: "slack.message.posted",
    label: "Message in a channel",
  },
];

const when = (...ids: string[]) =>
  TRIGGER_EVENTS.filter((event) => ids.includes(event.id));

const base = {
  owner: charlie,
  model: "Opus 5.5",
  repository: "avazal/avazal",
  createdAt: at(5, "10:00"),
};

export const seedTriggers = (): Trigger[] => [
  {
    ...base,
    id: "trg_changelog",
    name: "Changelog on merge",
    status: "on",
    enabled: true,
    summary: "Add a line for the change to the changelog in #releases",
    prompt:
      "When a pull request merges into main, add one line describing the change to the changelog thread in #releases.",
    when: when("github.pull_request.merged"),
    lastFiredAt: at(0, "10:42"),
  },
  {
    ...base,
    id: "trg_acme_ships",
    name: "Tell Maya when Acme ships",
    status: "on",
    enabled: true,
    summary: "When an Acme ticket reaches production, DM Maya what changed",
    prompt:
      "When a ticket labelled Acme reaches production, DM Maya a two-line summary of what changed and the ticket link.",
    when: [
      {
        id: "linear.issue.moved",
        source: "linear",
        type: "linear.issue.moved",
        label: "Issue moved",
      },
      {
        id: "vercel.deployment.succeeded",
        source: "vercel",
        type: "vercel.deployment.succeeded",
        label: "Deployed to production",
      },
    ],
    lastFiredAt: at(0, "10:51"),
  },
  {
    ...base,
    id: "trg_shipped",
    name: "Has it shipped?",
    status: "on",
    enabled: true,
    summary:
      "If someone asks whether something shipped, reply in thread with its chain",
    prompt:
      "If someone in # eng asks whether something has shipped, reply in the thread with its chain and where it is now.",
    when: [
      {
        id: "slack.message.posted",
        source: "slack",
        type: "slack.message.posted",
        label: "Any message in # eng",
      },
    ],
    lastFiredAt: at(0, "10:48"),
  },
  {
    ...base,
    id: "trg_deploy_triage",
    name: "Failed deploy triage",
    status: "on",
    enabled: true,
    summary: "Find the commit that broke it and post the fix plan in # eng",
    prompt:
      "When a deploy fails, find the commit that most likely broke it and post a short fix plan in # eng.",
    when: when("vercel.deployment.failed"),
    lastFiredAt: at(0, "09:31"),
  },
  {
    ...base,
    id: "trg_nudge_reviews",
    name: "Nudge slow reviews",
    status: "failing",
    enabled: true,
    createdAt: at(5, "10:00"),
    summary: "If a review sits for a working day, nudge the reviewer in Slack",
    prompt:
      "If a review request sits for a working day with no review, DM the reviewer in Slack with a one-line summary of the PR and a link. Skip drafts and anything that already has an approval.",
    when: when("github.pull_request.review_requested"),
    lastFiredAt: at(0, "10:20"),
  },
  {
    ...base,
    id: "trg_label_issues",
    name: "Label new issues",
    status: "paused",
    enabled: false,
    summary: "Label each new issue with its area of the codebase",
    prompt:
      "When a new issue is created, label it with the area of the codebase it touches.",
    when: [
      {
        id: "linear.issue.created",
        source: "linear",
        type: "linear.issue.created",
        label: "Issue created",
      },
    ],
  },
];

export const seedRuns = (): TriggerRun[] => [
  {
    id: "run_1051",
    triggerId: "trg_acme_ships",
    triggerName: "Tell Maya when Acme ships",
    eventId: "evt_01log1051vercelapiproduction",
    at: at(0, "10:51"),
    status: "succeeded",
    action: "dm",
    person: maya,
    object: "api to production",
    chain: "ENG-412",
  },
  {
    id: "run_1048",
    triggerId: "trg_shipped",
    triggerName: "Has it shipped?",
    eventId: "evt_01log1048slackmayaeng",
    at: at(0, "10:48"),
    status: "succeeded",
    action: "reply",
    person: maya,
    channel: "eng",
    chain: "ENG-412",
  },
  {
    id: "run_1042",
    triggerId: "trg_changelog",
    triggerName: "Changelog on merge",
    eventId: "evt_01log1042githubmerged1184",
    at: at(0, "10:42"),
    status: "succeeded",
    action: "post",
    channel: "releases",
    object: "#1184 Ledger ingest for Linear",
    chain: "ENG-412",
  },
  {
    id: "run_1020",
    triggerId: "trg_nudge_reviews",
    triggerName: "Nudge slow reviews",
    eventId: "evt_02person1002changes1187",
    at: at(0, "10:20"),
    status: "failed",
    action: "nudge",
    person: priya,
    object: "#1187 Backfill Slack history",
    chain: "ENG-418",
    failure: {
      reason: "Slack disconnected for Autumn",
      source: "slack",
      waitingSince: at(1, "09:58"),
    },
  },
  {
    id: "run_0931",
    triggerId: "trg_deploy_triage",
    triggerName: "Failed deploy triage",
    eventId: "evt_01log0931vercelwebstaging",
    at: at(0, "09:31"),
    status: "succeeded",
    action: "plan",
    object: "web on staging",
    chain: "ENG-409",
  },
  {
    id: "run_y1602",
    triggerId: "trg_nudge_reviews",
    triggerName: "Nudge slow reviews",
    eventId: "evt_01log1640linearcreated409",
    at: at(1, "16:02"),
    status: "succeeded",
    action: "nudge",
    person: dan,
    object: "#1183 Person merge rules",
    chain: "ENG-405",
  },
  {
    id: "run_y1130",
    triggerId: "trg_nudge_reviews",
    triggerName: "Nudge slow reviews",
    eventId: "evt_01log1640linearcreated409",
    at: at(1, "11:30"),
    status: "succeeded",
    action: "nudge",
    person: charlie,
    object: "#1179 Neutral focus ring",
    chain: "ENG-401",
  },
];
