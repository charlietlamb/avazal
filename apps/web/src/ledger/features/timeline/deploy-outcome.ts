import type { EventView } from "@/ledger/api/contract/event";

const DEPLOY_VERB: Readonly<Record<string, string>> = {
  "slack.deployment.started": "started deploying to",
  "slack.deployment.succeeded": "deployed to",
  "slack.deployment.failed": "failed to deploy to",
};

export const deployKey = (event: EventView) =>
  DEPLOY_VERB[event.type] === undefined
    ? undefined
    : `deploy\n${event.subject}`;

export const deployVerb = (event: EventView) =>
  DEPLOY_VERB[event.type] ?? "deployed to";
