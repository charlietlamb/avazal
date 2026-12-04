import type { EventInput } from "../../src/event";
import { type FixtureTopic, pick } from "./fixture-topics";

type NoiseDraft = Pick<
  EventInput,
  "type" | "subject" | "title" | "text" | "data"
>;

const chatter = [
  "I moved the handoff to 2pm; the support notes are in the channel bookmark.",
  "Can someone check the mobile build? The screenshot is from yesterday's artifact.",
  "Thanks for picking up the rota. I'll take Tuesday if you can cover Friday.",
  "Is the staging URL on the runbook still current? I'm getting the old landing page.",
  "Heads up: the test tenant is about to reset. Please export any repro notes first.",
  "Nice catch on the review. I couldn't reproduce this with the default workspace.",
  "Which dashboard has the new retention metric? The old one stopped refreshing.",
  "I put the customer feedback in the triage doc. No action needed before standup.",
  "The QA queue is clear for me; ping if another device is still showing the red banner.",
  "The preview links have expired. I'll attach the new build when CI catches up.",
] as const;

export const slackNoise = (
  subject: string,
  channel: string,
  displayName: string,
  topic: FixtureTopic,
  variant: number
): NoiseDraft => {
  const bot = variant < 16;
  const message =
    variant < 65
      ? pick(chatter, variant)
      : `I reproduced ${topic.issue} in staging. My theory is that ${topic.cue}. Could you test the preview build too?`;
  return {
    type: bot ? "slack.message.posted" : "slack.message.replied",
    subject,
    title: bot
      ? `#${channel} · workflow notification`
      : `#${channel} · thread reply`,
    text: bot
      ? `Nightly ${topic.component} digest: 4 checks retried, 3 succeeded, 1 awaiting owner review.`
      : message,
    data: { channel, displayName },
  };
};

const githubKinds = [
  "pull_request.opened",
  "pull_request.reviewed",
  "check_run.completed",
  "commit.pushed",
  "deployment.succeeded",
  "pull_request.merged",
] as const;

export const githubNoise = (
  project: string,
  run: number,
  topic: FixtureTopic,
  variant: number
): NoiseDraft => {
  const kind = pick(githubKinds, variant);
  const pull = `github:${project}/pull/${run}`;
  const title = `Update ${topic.component} regression fixtures`;
  const text = `While investigating ${topic.issue}, we noticed that ${topic.cue}. This change updates the test only; it does not ship the production fix.`;
  switch (kind) {
    case "pull_request.opened":
    case "pull_request.merged":
      return {
        type: `github.${kind}`,
        subject: pull,
        title,
        text,
        data: { number: run, base: "main" },
      };
    case "pull_request.reviewed":
      return {
        type: `github.${kind}`,
        subject: `${pull}/reviews/${variant}`,
        title: "Requested changes to fixture coverage",
        text,
        data: { state: "changes_requested" },
      };
    case "check_run.completed":
      return {
        type: `github.${kind}`,
        subject: `github:${project}/checks/${run}`,
        title: "CI passed: unit tests and lint",
        text: "The second job picked up the cached dependencies. No lint findings.",
        data: { conclusion: "success" },
      };
    case "commit.pushed":
      return {
        type: `github.${kind}`,
        subject: `github:${project}/commit/${run.toString(16).padStart(40, "0")}`,
        title,
        text,
        data: { branch: "chore/test-fixtures" },
      };
    default:
      return {
        type: `github.${kind}`,
        subject: `github:${project}/deployments/${run}`,
        title: `Preview refreshed: ${topic.component}`,
        text: "The preview deployment rebuilt after a dependency update. Production is unchanged.",
        data: { environment: "preview" },
      };
  }
};

export const agentNoise = (
  session: number,
  topic: FixtureTopic,
  variant: number
): NoiseDraft => {
  const harness = variant % 5 === 0 ? "capy" : "codex";
  const failed = variant % 3 === 0;
  return {
    type: failed ? "agent.session.failed" : "agent.session.completed",
    subject: `agent:${harness}-background-${session}`,
    title: `${harness === "capy" ? "Capy" : "Codex"}: investigate ${topic.component} regression`,
    text: failed
      ? `Could not reproduce ${topic.issue}; the staging database reset during the job. Left diagnostic notes, no files changed.`
      : `Read the relevant stack trace and checked the test history. Results point to a staging-only configuration for ${topic.component}; no PR was opened.`,
    data: {
      harness,
      inputTokens: 4500 + variant * 271,
      outputTokens: 320 + variant * 113,
      tokenCostUsd: (5 + variant) / 100,
    },
  };
};

export const ticketNoise = (
  key: string,
  topic: FixtureTopic,
  variant: number
): NoiseDraft => {
  const normalPriority = variant % 3 === 0 ? "P1" : "P2";
  return {
    type: variant < 72 ? "linear.issue.created" : "linear.issue.updated",
    subject: `linear:${key}`,
    title: `${key}: triage ${topic.issue}`,
    text: "Reported in a test workspace; impact not yet confirmed. Please add account tier and client build before scheduling work.",
    data: {
      identifier: key,
      priority: variant % 19 === 0 ? "P0" : normalPriority,
      status: variant < 50 ? "triage" : "backlog",
    },
  };
};
