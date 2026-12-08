import {
  DeploymentEvent,
  type LedgerGithubWhen,
  PullRequestEvent,
} from "@avazal/triggers/schema/github-when";
import { picked } from "@avazal/triggers/schema/selection";
import { Schema } from "effect";
import type { GithubEvents } from "@/triggers/github-events";
import type { ProviderCatalog } from "@/triggers/ledger-catalog";
import { conditionsForLedgerEvents } from "@/triggers/ledger-when-catalog";

export const githubCatalog = (
  entries: ProviderCatalog["github"],
  source: LedgerGithubWhen
) => {
  const deployments = entries
    .filter(({ family }) => family === "deployments")
    .map(({ value }) => value)
    .filter(Schema.is(DeploymentEvent));
  const pullRequests = entries
    .filter(({ family }) => family === "pullRequests")
    .map(({ value }) => value)
    .filter(Schema.is(PullRequestEvent));
  const picks = [
    ...(source.deployments === undefined
      ? []
      : (source.deployments._tag === "Any"
          ? DeploymentEvent.literals
          : picked(source.deployments)
        ).map((event) => `deployments.${event}`)),
    ...(source.pullRequests === undefined
      ? []
      : (source.pullRequests._tag === "Any"
          ? PullRequestEvent.literals
          : picked(source.pullRequests)
        ).map((event) => `pullRequests.${event}`)),
  ];
  const conditions = conditionsForLedgerEvents(
    entries,
    picks.length === 0 ? entries.map(({ pick }) => pick) : picks
  );
  const events: GithubEvents = {
    conditions: new Set(
      conditions.filter((condition) => condition !== "where")
    ),
    deployments,
    issues: [],
    pullRequests,
  };
  return {
    events,
    labels: new Map(entries.map(({ value, label }) => [value, label])),
  };
};
