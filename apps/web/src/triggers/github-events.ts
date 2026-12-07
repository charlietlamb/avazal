import type {
  DeploymentEvent,
  IssueEvent,
  PullRequestEvent,
} from "@avazal/triggers/schema/github-when";

type GithubCondition = "repositories" | "branches" | "chain" | "bots";

export interface GithubEvents {
  readonly conditions: ReadonlySet<GithubCondition>;
  readonly deployments: readonly DeploymentEvent[];
  readonly issues: readonly IssueEvent[];
  readonly pullRequests: readonly PullRequestEvent[];
}
