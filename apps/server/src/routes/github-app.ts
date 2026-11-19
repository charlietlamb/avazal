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

export const githubApiOrigin = Config.string("GITHUB_API_ORIGIN").pipe(
  Config.withDefault("https://api.github.com"),
  Config.validate({
    message: "GitHub API origin must be api.github.com or loopback.",
    validation: (value) => {
      if (!URL.canParse(value)) {
        return false;
      }
      const url = new URL(value);
      return (
        value === url.origin &&
        (value === "https://api.github.com" ||
          (url.protocol === "http:" && url.hostname === "127.0.0.1"))
      );
    },
  })
);

const readGithubResponse = <A, I, M>(
  path: string,
  token: string,
  schema: Schema.Schema<A, I>,
  origin: string,
  method: "GET" | "POST",
  missing: (() => M) | undefined
) =>
  Effect.gen(function* () {
    const { response, body } = yield* Effect.tryPromise({
      try: async (signal) => {
        const result = await fetch(`${origin}${path}`, {
          method,
          signal,
          redirect: "error",
          headers: {
            accept: "application/vnd.github+json",
            authorization: `Bearer ${token}`,
            "x-github-api-version": "2022-11-28",
          },
        });
        return {
          response: result,
          body: result.ok ? await result.json() : undefined,
        };
      },
      catch: () => new HttpApiError.ServiceUnavailable(),
    });
    if (!response.ok) {
      const limited =
        response.headers.has("retry-after") ||
        response.headers.get("x-ratelimit-remaining") === "0";
      if (!limited && response.status === 404 && missing) {
        return missing();
      }
      if (!limited && [401, 403, 404].includes(response.status)) {
        return yield* new HttpApiError.Forbidden();
      }
      return yield* new HttpApiError.ServiceUnavailable();
    }
    return yield* Effect.try({
      try: () => Schema.decodeUnknownSync(schema)(body),
      catch: () => new HttpApiError.ServiceUnavailable(),
    });
  }).pipe(
    Effect.timeoutFail({
      duration: "8 seconds",
      onTimeout: () => new HttpApiError.ServiceUnavailable(),
    })
  );

export const githubRequest = <A, I>(
  path: string,
  token: string,
  schema: Schema.Schema<A, I>,
  origin: string,
  method: "GET" | "POST" = "GET"
) =>
  readGithubResponse<A, I, never>(
    path,
    token,
    schema,
    origin,
    method,
    undefined
  );

export const githubRequestOptional = <A, I>(
  path: string,
  token: string,
  schema: Schema.Schema<A, I>,
  origin: string
) => readGithubResponse(path, token, schema, origin, "GET", () => null);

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
        `/user/installations/${installationId}/repositories?per_page=${REPOSITORIES_PER_PAGE}&page=${page}`,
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
    return yield* new HttpApiError.Forbidden();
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
      catch: () => new HttpApiError.ServiceUnavailable(),
    });
    const installation = yield* githubRequest(
      `/app/installations/${installationId}`,
      signed,
      Installation,
      origin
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
      catch: () => new HttpApiError.ServiceUnavailable(),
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
