import { RepoAccess } from "@avazal/agents/ports/repo-access";
import { Database } from "@avazal/db/client";
import { githubInstallation } from "@avazal/db/schema";
import { eq } from "drizzle-orm";
import { Array as Arr, Effect, Layer, Option, Redacted, Schema } from "effect";
import {
  githubApiOrigin,
  githubAppConfig,
  githubInstallationToken,
  githubRequest,
} from "../routes/github-app";
import { GithubRepository } from "../routes/github-development-identity";

const InstallationRepositories = Schema.Struct({
  repositories: Schema.Array(GithubRepository),
});

interface Granted {
  readonly repositories: readonly string[];
  readonly token: Redacted.Redacted<string>;
}

export const GithubRepoAccessLive = Layer.effect(
  RepoAccess,
  Effect.gen(function* () {
    const db = yield* Database;
    const app = yield* githubAppConfig;
    const origin = yield* githubApiOrigin;

    const grants = (organizationId: string) =>
      Effect.promise(() =>
        db
          .select({
            id: githubInstallation.id,
            repositoryIds: githubInstallation.repositoryIds,
          })
          .from(githubInstallation)
          .where(eq(githubInstallation.organizationId, organizationId))
      );

    const granted = (
      organizationId: string
    ): Effect.Effect<readonly Granted[]> =>
      Option.match(app, {
        onNone: () => Effect.succeed([]),
        onSome: (config) =>
          Effect.flatMap(grants(organizationId), (rows) =>
            Effect.forEach(
              rows,
              (grant) =>
                Effect.gen(function* () {
                  const token = yield* githubInstallationToken(
                    config,
                    grant.id,
                    origin
                  );
                  const { repositories } = yield* githubRequest(
                    "/installation/repositories?per_page=100",
                    Redacted.value(token),
                    InstallationRepositories,
                    origin
                  );
                  return {
                    token,
                    repositories: repositories
                      .filter((repo) =>
                        grant.repositoryIds.includes(String(repo.id))
                      )
                      .map((repo) => `${repo.owner.login}/${repo.name}`),
                  };
                }),
              { concurrency: 4 }
            )
          ).pipe(
            Effect.catchAll(() =>
              Effect.logWarning("GitHub repositories unavailable").pipe(
                Effect.as([])
              )
            ),
            Effect.annotateLogs({ organizationId })
          ),
      });

    return RepoAccess.of({
      targets: (organizationId) =>
        granted(organizationId).pipe(
          Effect.map((all) =>
            all.flatMap(({ repositories }) =>
              repositories.map((repository) => ({
                id: repository,
                label: repository,
              }))
            )
          ),
          Effect.withSpan("RepoAccess.targets")
        ),
      secrets: (organizationId, repository) =>
        granted(organizationId).pipe(
          Effect.map((all) =>
            Option.match(
              Arr.findFirst(all, ({ repositories }) =>
                repositories.includes(repository)
              ),
              {
                onNone: () => ({}),
                onSome: ({ token }) => ({ GH_TOKEN: Redacted.value(token) }),
              }
            )
          ),
          Effect.withSpan("RepoAccess.secrets", {
            attributes: { repository },
          })
        ),
    });
  })
);
