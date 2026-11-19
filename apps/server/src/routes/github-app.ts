import { createSign } from "node:crypto";
import { optionalRedacted, optionalString } from "@avazal/config";
import { HttpApiError } from "@effect/platform";
import { Clock, Config, Effect, Option, Redacted, Schema } from "effect";

const AppId = Schema.String.pipe(Schema.pattern(/^[1-9]\d*$/));
const AppSlug = Schema.String.pipe(Schema.pattern(/^[a-z\d-]+$/));
const Id = Schema.Positive.pipe(Schema.int());
const Installation = Schema.Struct({
  app_id: Id,
  account: Schema.Struct({ id: Id }),
  suspended_at: Schema.NullOr(Schema.String),
});
const Repositories = Schema.Struct({
  total_count: Schema.NonNegativeInt,
  repositories: Schema.Array(Schema.Struct({ id: Id })),
});

export const githubAppConfig = Config.all({
  id: optionalString("GITHUB_APP_ID"),
  slug: optionalString("GITHUB_APP_SLUG"),
  key: optionalRedacted("GITHUB_APP_PRIVATE_KEY"),
}).pipe(
  Config.map(({ id, slug, key }) =>
    Option.all({
      id: Option.flatMap(id, Schema.decodeUnknownOption(AppId)),
      slug: Option.flatMap(slug, Schema.decodeUnknownOption(AppSlug)),
      key,
    })
  )
);

interface IdAndKey {
  readonly id: string;
  readonly key: Redacted.Redacted<string>;
}

const encode = (value: unknown) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

const appToken = ({ id, key }: IdAndKey, now: number) => {
  const seconds = Math.floor(now / 1000);
  const claims = `${encode({ alg: "RS256", typ: "JWT" })}.${encode({
    iss: id,
    iat: seconds - 60,
    exp: seconds + 540,
  })}`;
  const signature = createSign("RSA-SHA256")
    .update(claims)
    .sign(Redacted.value(key).replaceAll("\\n", "\n"), "base64url");
  return `${claims}.${signature}`;
};

const githubGet = <A, I>(
  path: string,
  token: string,
  schema: Schema.Schema<A, I>
) =>
  Effect.tryPromise({
    try: async (signal) => {
      const response = await fetch(`https://api.github.com${path}`, {
        signal,
        redirect: "error",
        headers: {
          accept: "application/vnd.github+json",
          authorization: `Bearer ${token}`,
          "x-github-api-version": "2022-11-28",
        },
      });
      if (!response.ok) {
        throw new Error("GitHub request rejected");
      }
      return Schema.decodeUnknownSync(schema)(await response.json());
    },
    catch: () => new HttpApiError.Forbidden(),
  }).pipe(
    Effect.timeoutFail({
      duration: "8 seconds",
      onTimeout: () => new HttpApiError.ServiceUnavailable(),
    })
  );

const REPOSITORIES_PER_PAGE = 100;

const repositoryIds = (installationId: string, userToken: string) =>
  Effect.gen(function* () {
    const ids = new Set<string>();
    for (let page = 1; ; page++) {
      const result = yield* githubGet(
        `/user/installations/${installationId}/repositories?per_page=${REPOSITORIES_PER_PAGE}&page=${page}`,
        userToken,
        Repositories
      );
      const previousSize = ids.size;
      for (const repo of result.repositories) {
        ids.add(String(repo.id));
      }
      if (ids.size === result.total_count && ids.size > 0) {
        return [...ids];
      }
      if (
        result.repositories.length < REPOSITORIES_PER_PAGE ||
        ids.size === previousSize
      ) {
        break;
      }
    }
    return yield* new HttpApiError.Forbidden();
  });

export const verifyGithubInstallation = (
  config: IdAndKey,
  installationId: string,
  userToken: Redacted.Redacted<string>
) =>
  Effect.gen(function* () {
    const now = yield* Clock.currentTimeMillis;
    const signed = yield* Effect.try({
      try: () => appToken(config, now),
      catch: () => new HttpApiError.ServiceUnavailable(),
    });
    const installation = yield* githubGet(
      `/app/installations/${installationId}`,
      signed,
      Installation
    );
    if (
      String(installation.app_id) !== config.id ||
      installation.suspended_at
    ) {
      return yield* new HttpApiError.Forbidden();
    }
    return {
      githubOwnerId: String(installation.account.id),
      repositoryIds: yield* repositoryIds(
        installationId,
        Redacted.value(userToken)
      ),
    };
  }).pipe(Effect.withSpan("GitHubApp.verifyInstallation"));
