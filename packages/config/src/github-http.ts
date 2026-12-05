import { Data, Effect, Schema } from "effect";

export class GithubAccessDenied extends Data.TaggedError(
  "GithubAccessDenied"
) {}
export class GithubProviderUnavailable extends Data.TaggedError(
  "GithubProviderUnavailable"
) {}

export const githubRequest = <A, I>(
  path: string,
  token: string,
  schema: Schema.Schema<A, I>,
  origin: string,
  method: "GET" | "POST" = "GET"
) =>
  githubJson(
    `${origin}${path}`,
    {
      method,
      headers: {
        accept: "application/vnd.github+json",
        authorization: `Bearer ${token}`,
        "x-github-api-version": "2022-11-28",
      },
    },
    schema,
    [401, 403, 404]
  ).pipe(Effect.withSpan("GitHubApp.request"));

export const githubJson = <A, I>(
  url: string,
  init: RequestInit,
  schema: Schema.Schema<A, I>,
  deniedStatuses: readonly number[]
) =>
  Effect.gen(function* () {
    const { response, body } = yield* Effect.tryPromise({
      try: async (signal) => {
        const result = await fetch(url, { ...init, signal, redirect: "error" });
        return {
          response: result,
          body: result.ok ? await result.json() : undefined,
        };
      },
      catch: () => new GithubProviderUnavailable(),
    });
    if (!response.ok) {
      const limited =
        response.headers.has("retry-after") ||
        response.headers.get("x-ratelimit-remaining") === "0";
      if (!limited && deniedStatuses.includes(response.status)) {
        return yield* new GithubAccessDenied();
      }
      return yield* new GithubProviderUnavailable();
    }
    return yield* Effect.try({
      try: () => Schema.decodeUnknownSync(schema)(body),
      catch: () => new GithubProviderUnavailable(),
    });
  }).pipe(
    Effect.timeoutFail({
      duration: "8 seconds",
      onTimeout: () => new GithubProviderUnavailable(),
    })
  );
