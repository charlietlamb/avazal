import { createHmac } from "node:crypto";
import { signBody } from "@avazal/crypto/webhooks/slack-v0";
import { ConfigProvider } from "effect";
import { SLACK_SIGNING_SECRET } from "../tests/support/harness-config";
import type { Step } from "./write-steps";

export const github = { installation: 123_456, owner: 67_890, repo: 101 };
export const linear = {
  id: "6f1c3a52-8f6e-4c43-9e1e-2b8c1f0d4a11",
  team: "team-bench",
  key: "BENCH",
};
export const slack = {
  app: "ABENCH",
  channel: "CBENCH",
  team: "TBENCH",
  user: "UBENCH",
};

const GITHUB_SECRET = "synthetic-bench-github-secret";
const LINEAR_SECRET = "synthetic-bench-linear-secret";
const OFFLINE = "http://127.0.0.1:1";

export const providerConfig = ConfigProvider.fromMap(
  new Map(
    Object.entries({
      GITHUB_APP_ID: "42",
      GITHUB_APP_SLUG: "bench",
      GITHUB_APP_PRIVATE_KEY: "unused-local-ingress-fixture",
      GITHUB_API_ORIGIN: OFFLINE,
      GITHUB_WEBHOOK_SECRET: GITHUB_SECRET,
      LEDGER_GITHUB_CLIENT_ID: "bench",
      LEDGER_GITHUB_CLIENT_SECRET: "bench",
      LEDGER_GITHUB_WEB_ORIGIN: OFFLINE,
      LEDGER_LINEAR_API_ORIGIN: OFFLINE,
      LEDGER_LINEAR_CLIENT_ID: "bench",
      LEDGER_LINEAR_CLIENT_SECRET: "bench",
      LEDGER_LINEAR_WEBHOOK_SECRET: LINEAR_SECRET,
      LEDGER_LINEAR_WEB_ORIGIN: OFFLINE,
      LEDGER_SITE_ORIGIN: OFFLINE,
      SLACK_SIGNING_SECRET,
    })
  )
);

const digest = (secret: string, body: object) =>
  createHmac("sha256", secret).update(JSON.stringify(body)).digest("hex");

const delivery = (
  provider: string,
  body: object,
  headers: Record<string, string>
): Step => ({
  name: `${provider} ingress`,
  path: `/${provider}/events`,
  body,
  options: { anonymous: true, headers },
  status: 202,
});

const slackDelivery = (turn: number, seconds: number) => {
  const timestamp = String(seconds);
  const body = {
    type: "event_callback",
    api_app_id: slack.app,
    team_id: slack.team,
    event_id: `EvBench${turn}`,
    event_time: seconds,
    event: {
      type: "message",
      channel: slack.channel,
      channel_type: "channel",
      text: "Synthetic Ledger intake benchmark",
      user: slack.user,
      ts: `${seconds}.${String(turn).padStart(6, "0")}`,
    },
  };
  return delivery("slack", body, {
    "x-slack-request-timestamp": timestamp,
    "x-slack-signature": signBody(
      SLACK_SIGNING_SECRET,
      timestamp,
      Buffer.from(JSON.stringify(body))
    ),
  });
};

const githubDelivery = (turn: number) => {
  const body = {
    ref: "refs/heads/main",
    installation: { id: github.installation },
    repository: {
      id: github.repo,
      full_name: "bench/repo",
      default_branch: "main",
      owner: { id: github.owner },
    },
    sender: { login: "ledger-bench", type: "User" },
    commits: [
      {
        id: `a11ce${turn}`,
        message: "Synthetic Ledger intake benchmark",
        timestamp: "2026-12-02T10:00:00Z",
        author: { name: "Ledger Tester", username: "ledger-bench" },
        modified: ["checkout/totals.ts"],
      },
    ],
  };
  return delivery("github", body, {
    "x-github-event": "push",
    "x-github-delivery": `bench-${turn}`,
    "x-hub-signature-256": `sha256=${digest(GITHUB_SECRET, body)}`,
  });
};

const linearDelivery = (turn: number, iso: string) => {
  const body = {
    action: "create",
    type: "Issue",
    organizationId: linear.id,
    actor: { id: "bench-user", type: "user", name: "Ledger Tester" },
    data: {
      id: `bench-${turn}`,
      identifier: `${linear.key}-${turn + 1}`,
      title: "Synthetic Ledger intake benchmark",
      createdAt: iso,
      updatedAt: iso,
      state: { name: "Todo", type: "unstarted" },
      teamId: linear.team,
      team: { key: linear.key },
    },
  };
  return delivery("linear", body, {
    "linear-event": "Issue",
    "linear-delivery": `bench-${turn}`,
    "linear-signature": digest(LINEAR_SECRET, body),
  });
};

export const providerDeliveries = (turn: number, now: number) => [
  slackDelivery(turn, Math.floor(now / 1000)),
  githubDelivery(turn),
  linearDelivery(turn, new Date(now).toISOString()),
];
