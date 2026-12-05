import { githubRequest } from "@avazal/config/github-http";
import type { LedgerGithubOAuthConfig } from "@avazal/config/github-ledger-oauth";
import { getOAuthState } from "better-auth/api";
import type { GenericOAuthConfig } from "better-auth/plugins";
import { Effect, Option, Redacted, Schema } from "effect";

export const LEDGER_GITHUB_PROVIDER_ID = "github-ledger";
export const LEDGER_GITHUB_CALLBACK_PATH = `/oauth2/callback/${LEDGER_GITHUB_PROVIDER_ID}`;
export const LEDGER_GITHUB_LINK_PATHS = [
  "/sign-in/oauth2",
  "/oauth2/link",
  LEDGER_GITHUB_CALLBACK_PATH,
];

const GithubUser = Schema.Struct({
  id: Schema.Positive.pipe(Schema.int()),
  login: Schema.optional(Schema.NonEmptyString),
});

const githubUser = (token: string, apiOrigin: string) =>
  githubRequest("/user", token, GithubUser, apiOrigin).pipe(
    Effect.map(({ id, login = String(id) }) => ({
      id: String(id),
      name: login,
      email: `${id}+${login}@users.noreply.github.com`,
      emailVerified: false,
    })),
    Effect.option,
    Effect.map(Option.getOrNull),
    Effect.withSpan("LedgerGithub.user")
  );

export const ledgerGithubProvider = (
  config: LedgerGithubOAuthConfig,
  apiOrigin: string
): GenericOAuthConfig => ({
  providerId: LEDGER_GITHUB_PROVIDER_ID,
  clientId: config.clientId,
  clientSecret: Redacted.value(config.clientSecret),
  authorizationUrl: new URL("/login/oauth/authorize", config.webOrigin).href,
  tokenUrl: new URL("/login/oauth/access_token", config.webOrigin).href,
  pkce: true,
  disableSignUp: true,
  getUserInfo: async ({ accessToken }) =>
    (await getOAuthState())?.link && accessToken
      ? Effect.runPromise(githubUser(accessToken, apiOrigin))
      : null,
});
