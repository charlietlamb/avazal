import { GithubRepositoryId } from "@avazal/schema/ambient/triggers/github-when";
import type {
  GithubCandidate,
  GithubRepositoryChoice,
} from "@avazal/schema/tasks/work";
import { Effect, Redacted, Schema } from "effect";
import { githubInstallationToken, githubRequest } from "./github-app";
import {
  GithubRepository,
  githubBranchUrl,
  githubPullUrl,
} from "./github-development-identity";

type App = Parameters<typeof githubInstallationToken>[0];

interface Grant {
  readonly id: string;
  readonly repositoryIds: readonly string[];
}

type Read = <A, I>(
  path: string,
  schema: Schema.Schema<A, I>
) => ReturnType<typeof githubRequest<A, I>>;

const InstallationRepositories = Schema.Struct({
  repositories: Schema.Array(GithubRepository),
});
const OpenPulls = Schema.Array(
  Schema.Struct({ number: Schema.Int, title: Schema.String })
);
const Branches = Schema.Array(Schema.Struct({ name: Schema.String }));

const RANK: Readonly<Record<GithubCandidate["kind"], number>> = {
  pull: 0,
  branch: 1,
};

const repositoryCandidates = (read: Read, repository: string) =>
  Effect.all(
    [
      read(
        `/repos/${repository}/pulls?state=open&sort=updated&direction=desc&per_page=50`,
        OpenPulls
      ),
      read(`/repos/${repository}/branches?per_page=100`, Branches),
    ],
    { concurrency: 2 }
  ).pipe(
    Effect.map(([pulls, branches]): GithubCandidate[] => [
      ...pulls.map((pull) => ({
        kind: "pull" as const,
        repository,
        title: pull.title,
        number: pull.number,
        url: githubPullUrl(repository, pull.number),
      })),
      ...branches.map((branch) => ({
        kind: "branch" as const,
        repository,
        title: branch.name,
        number: null,
        url: githubBranchUrl(repository, branch.name),
      })),
    ])
  );

const readerOf = (app: App, origin: string, grant: Grant) =>
  Effect.map(
    githubInstallationToken(app, grant.id, origin),
    (token): Read =>
      (path, schema) =>
        githubRequest(path, Redacted.value(token), schema, origin)
  );

const grantedRepositories = (read: Read, grant: Grant) =>
  Effect.map(
    read("/installation/repositories?per_page=100", InstallationRepositories),
    ({ repositories }) =>
      repositories.filter((repo) =>
        grant.repositoryIds.includes(String(repo.id))
      )
  );

const grantCandidates = (app: App, origin: string, grant: Grant) =>
  Effect.gen(function* () {
    const read = yield* readerOf(app, origin, grant);
    const found = yield* Effect.forEach(
      yield* grantedRepositories(read, grant),
      (repo) => repositoryCandidates(read, `${repo.owner.login}/${repo.name}`),
      { concurrency: 4 }
    );
    return found.flat();
  }).pipe(
    Effect.tapError(() =>
      Effect.logWarning("GitHub candidates unavailable for an installation")
    ),
    Effect.annotateLogs({ installationId: grant.id }),
    Effect.orElseSucceed((): GithubCandidate[] => [])
  );

export const githubCandidates = (
  app: App,
  origin: string,
  grants: readonly Grant[]
) =>
  Effect.forEach(grants, (grant) => grantCandidates(app, origin, grant), {
    concurrency: 2,
  }).pipe(
    Effect.map((found) =>
      found.flat().toSorted((a, b) => RANK[a.kind] - RANK[b.kind])
    ),
    Effect.withSpan("GitHubCandidates.list")
  );

const grantRepositories = (app: App, origin: string, grant: Grant) =>
  Effect.flatMap(readerOf(app, origin, grant), (read) =>
    grantedRepositories(read, grant)
  ).pipe(
    Effect.tapError(() =>
      Effect.logWarning("GitHub repositories unavailable for an installation")
    ),
    Effect.annotateLogs({ installationId: grant.id }),
    Effect.orElseSucceed(() => [])
  );

export const githubRepositories = (
  app: App,
  origin: string,
  grants: readonly Grant[]
) =>
  Effect.forEach(grants, (grant) => grantRepositories(app, origin, grant), {
    concurrency: 2,
  }).pipe(
    Effect.map((found) =>
      found
        .flat()
        .map(
          (repo): GithubRepositoryChoice => ({
            id: GithubRepositoryId.make(String(repo.id)),
            name: `${repo.owner.login}/${repo.name}`,
          })
        )
        .toSorted((a, b) => a.name.localeCompare(b.name))
    ),
    Effect.withSpan("GitHubCandidates.repositories")
  );
