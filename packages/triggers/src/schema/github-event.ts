import { Schema } from "effect";
import {
  BranchName,
  GithubRepositoryId,
  IssueEvent,
  PullRequestEvent,
} from "./github-when";

export const GithubActor = Schema.Struct({
  login: Schema.String,
  type: Schema.String,
});
export type GithubActor = typeof GithubActor.Type;

const Common = Schema.Struct({
  deliveryId: Schema.UUID,
  installationId: Schema.String,
  repositoryId: GithubRepositoryId,
  repositoryName: Schema.String,
  branch: Schema.NullOr(BranchName),
  number: Schema.Int,
  title: Schema.String,
  url: Schema.String,
  actor: GithubActor,
  draft: Schema.Boolean,
  external: Schema.Boolean,
});

export const GithubEvent = Schema.Union(
  Schema.extend(
    Common,
    Schema.Struct({
      family: Schema.Literal("pullRequests"),
      event: PullRequestEvent,
    })
  ),
  Schema.extend(
    Common,
    Schema.Struct({ family: Schema.Literal("issues"), event: IssueEvent })
  )
).annotations({
  identifier: "GithubEvent",
  description: "A pull request or issue event from a GitHub webhook delivery.",
});
export type GithubEvent = typeof GithubEvent.Type;
