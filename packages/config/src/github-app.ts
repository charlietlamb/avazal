import { createSign } from "node:crypto";
import { Clock, Config, Effect, Option, Redacted, Schema } from "effect";
import { optionalRedacted, optionalString, providerOrigin } from "./config";
import {
  GithubAccessDenied,
  GithubProviderUnavailable,
  githubRequest,
} from "./github-http";

const AppId = Schema.String.pipe(Schema.pattern(/^[1-9]\d*$/));
const AppSlug = Schema.String.pipe(Schema.pattern(/^[a-z\d-]+$/));
const Id = Schema.Positive.pipe(Schema.int());
const Installation = Schema.Struct({
  app_id: Id,
  account: Schema.Union(
    Schema.Struct({
      id: Id,
      login: Schema.NonEmptyString,
      type: Schema.Literal("User", "Organization"),
    }),
    Schema.Struct({
      id: Id,
      slug: Schema.NonEmptyString,
      type: Schema.optional(Schema.Literal("Enterprise")),
    })
  ),
  repository_selection: Schema.Literal("all", "selected"),
  suspended_at: Schema.NullOr(Schema.String),
});
const Repositories = Schema.Struct({
  total_count: Schema.NonNegativeInt,
  repositories: Schema.Array(Schema.Struct({ id: Id })),
});

const githubApiOrigin = providerOrigin(
  "GITHUB_API_ORIGIN",
  "https://api.github.com"
);

export const githubAppConfig = Config.all({
  apiOrigin: githubApiOrigin,
  id: optionalString("GITHUB_APP_ID"),
  slug: optionalString("GITHUB_APP_SLUG"),
  key: optionalRedacted("GITHUB_APP_PRIVATE_KEY"),
}).pipe(
  Config.map(({ apiOrigin, id, slug, key }) =>
    Option.all({
      apiOrigin: Option.some(apiOrigin),
      id: Option.flatMap(id, Schema.decodeUnknownOption(AppId)),
      slug: Option.flatMap(slug, Schema.decodeUnknownOption(AppSlug)),
      key,
    })
  ),
  Config.orElse(() => Config.succeed(Option.none()))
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

export const githubWebhookSecret = optionalRedacted("GITHUB_WEBHOOK_SECRET");

const REPOSITORIES_PER_PAGE = 100;

const repositoryIds = (
  installationId: string,
  userToken: string,
  origin: string
) =>
  Effect.gen(function* () {
    const ids = new Set<string>();
    for (let page = 1; ; page++) {
      const result = yield* githubRequest(
        `/user/installations/${encodeURIComponent(installationId)}/repositories?per_page=${REPOSITORIES_PER_PAGE}&page=${page}`,
        userToken,
        Repositories,
        origin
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
    return yield* new GithubAccessDenied();
  });

export const verifyGithubInstallation = (
  config: IdAndKey,
  installationId: string,
  userToken: Redacted.Redacted<string>,
  origin = "https://api.github.com"
) =>
  Effect.gen(function* () {
    const now = yield* Clock.currentTimeMillis;
    const signed = yield* Effect.try({
      try: () => appToken(config, now),
      catch: () => new GithubProviderUnavailable(),
    });
    const installation = yield* githubRequest(
      `/app/installations/${encodeURIComponent(installationId)}`,
      signed,
      Installation,
      origin
    );
    if (
      String(installation.app_id) !== config.id ||
      installation.suspended_at !== null
    ) {
      return yield* new GithubAccessDenied();
    }
    return {
      githubOwnerId: String(installation.account.id),
      githubOwnerLogin:
        "login" in installation.account
          ? installation.account.login
          : installation.account.slug,
      githubOwnerType: installation.account.type ?? ("Enterprise" as const),
      repositorySelection: installation.repository_selection,
      repositoryIds: yield* repositoryIds(
        installationId,
        Redacted.value(userToken),
        origin
      ),
    };
  }).pipe(Effect.withSpan("GitHubApp.verifyInstallation"));

const InstallationToken = Schema.Struct({ token: Schema.NonEmptyString });

export const githubInstallationToken = (
  config: IdAndKey,
  installationId: string,
  origin: string
) =>
  Effect.gen(function* () {
    const now = yield* Clock.currentTimeMillis;
    const signed = yield* Effect.try({
      try: () => appToken(config, now),
      catch: () => new GithubProviderUnavailable(),
    });
    const { token } = yield* githubRequest(
      `/app/installations/${encodeURIComponent(installationId)}/access_tokens`,
      signed,
      InstallationToken,
      origin,
      "POST"
    );
    return Redacted.make(token);
  }).pipe(Effect.withSpan("GitHubApp.installationToken"));

const InstallationRepositories = Schema.Struct({
  total_count: Schema.NonNegativeInt,
  repositories: Schema.Array(
    Schema.Struct({
      id: Id,
      name: Schema.NonEmptyString,
      pushed_at: Schema.NullishOr(Schema.String),
    })
  ),
});

export type GithubInstallationRepository =
  (typeof InstallationRepositories.Type)["repositories"][number];

export const githubInstallationRepositories = (
  config: IdAndKey,
  installationId: string,
  origin: string
) =>
  Effect.gen(function* () {
    const token = Redacted.value(
      yield* githubInstallationToken(config, installationId, origin)
    );
    const repositories: GithubInstallationRepository[] = [];
    for (let page = 1; ; page++) {
      const result = yield* githubRequest(
        `/installation/repositories?per_page=${REPOSITORIES_PER_PAGE}&page=${page}`,
        token,
        InstallationRepositories,
        origin
      );
      repositories.push(...result.repositories);
      if (
        result.repositories.length < REPOSITORIES_PER_PAGE ||
        repositories.length >= result.total_count
      ) {
        return repositories;
      }
    }
  }).pipe(Effect.withSpan("GitHubApp.installationRepositories"));
