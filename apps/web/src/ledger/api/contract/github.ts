import { GithubScope } from "@avazal/ledger/schema/github-scope";
import { Schema } from "effect";

const GitHubUrl = Schema.String.pipe(
  Schema.filter((value) => {
    const url = URL.parse(value);
    return (
      url?.origin === "https://github.com" && !url.username && !url.password
    );
  })
);

const GitHubConnection = Schema.Struct({
  installationId: Schema.String,
  account: Schema.String,
  manageUrl: GitHubUrl,
  repositories: Schema.NonNegativeInt,
  status: Schema.Literal(
    "waiting",
    "live",
    "error",
    "disconnected",
    "revoked",
    "paused"
  ),
  lastEvent: Schema.optional(
    Schema.Struct({ at: Schema.String, title: Schema.String })
  ),
});

export type GitHubConnection = typeof GitHubConnection.Type;

export const isActiveInstallation = ({ status }: GitHubConnection) =>
  status === "live" ||
  status === "waiting" ||
  status === "error" ||
  status === "paused";

export const GitHubStatus = Schema.Struct({
  configured: Schema.Boolean,
  connections: Schema.Array(GitHubConnection),
});

const SetupPath = Schema.String.pipe(
  Schema.startsWith("/api/ledger/github/setup?")
);

export const GitHubStart = Schema.Struct({
  url: Schema.Union(GitHubUrl, SetupPath),
});

const GitHubRepo = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  selected: Schema.Boolean,
  pushedAt: Schema.optional(Schema.String),
});

export type GitHubRepo = typeof GitHubRepo.Type;

export const GitHubRepoPage = Schema.Struct({
  items: Schema.Array(GitHubRepo),
  scope: GithubScope,
});
