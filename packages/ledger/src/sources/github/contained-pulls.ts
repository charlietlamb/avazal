import { githubInstallationToken } from "@avazal/config/github-app";
import { githubJson } from "@avazal/config/github-http";
import { Effect, Redacted, Schema } from "effect";
import type { GithubApp } from "../../identity/match/contacts/github-contacts";

export interface MergedPull {
  readonly installationId: number;
  readonly mergedAt: string;
  readonly number: number;
  readonly repo: string;
}

export type ContainedPulls = (
  pull: MergedPull
) => Effect.Effect<readonly number[]>;

export const noContainedPulls: ContainedPulls = () => Effect.succeed([]);

const QUERY = `query($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) {
    pullRequest(number: $number) {
      commits(first: 100) {
        nodes { commit { associatedPullRequests(first: 10) { nodes { number mergedAt } } } }
      }
    }
  }
}`;

const Nodes = <A, I>(item: Schema.Schema<A, I>) =>
  Schema.Struct({ nodes: Schema.Array(item) });

const Commits = Schema.Struct({
  data: Schema.Struct({
    repository: Schema.NullOr(
      Schema.Struct({
        pullRequest: Schema.NullOr(
          Schema.Struct({
            commits: Nodes(
              Schema.Struct({
                commit: Schema.Struct({
                  associatedPullRequests: Nodes(
                    Schema.Struct({
                      number: Schema.Int,
                      mergedAt: Schema.NullOr(Schema.String),
                    })
                  ),
                }),
              })
            ),
          })
        ),
      })
    ),
  }),
});

const before = (pull: MergedPull, mergedAt: string | null) =>
  mergedAt !== null && Date.parse(mergedAt) < Date.parse(pull.mergedAt);

export const githubContainedPulls =
  (app: GithubApp): ContainedPulls =>
  (pull) =>
    Effect.gen(function* () {
      const token = yield* githubInstallationToken(
        app,
        String(pull.installationId),
        app.apiOrigin
      );
      const [owner, name] = pull.repo.split("/");
      const found = yield* githubJson(
        `${app.apiOrigin}/graphql`,
        {
          method: "POST",
          headers: {
            authorization: `Bearer ${Redacted.value(token)}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            query: QUERY,
            variables: { owner, name, number: pull.number },
          }),
        },
        Commits,
        [401, 403, 404]
      );
      const commits = found.data.repository?.pullRequest?.commits.nodes ?? [];
      return [
        ...new Set(
          commits.flatMap(({ commit }) =>
            commit.associatedPullRequests.nodes
              .filter(
                (found) =>
                  found.number !== pull.number && before(pull, found.mergedAt)
              )
              .map(({ number }) => number)
          )
        ),
      ].toSorted((a, b) => a - b);
    }).pipe(
      Effect.orElseSucceed(() => []),
      Effect.withSpan("GithubContainedPulls.read")
    );
