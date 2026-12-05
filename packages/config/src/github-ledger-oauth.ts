import { createHash, randomBytes } from "node:crypto";
import { Config, Effect, Option, Redacted, Schema } from "effect";
import { optionalRedacted, optionalString, providerOrigin } from "./config";
import { GithubAccessDenied, githubJson } from "./github-http";

export const LEDGER_GITHUB_STATE_PREFIX = "ledger_";
export const LEDGER_GITHUB_SETUP_PATH = "/api/ledger/github/setup";
export const LEDGER_GITHUB_CALLBACK_PATH = "/api/ledger/github/callback";

const ledgerSiteOrigin = providerOrigin(
  "LEDGER_SITE_ORIGIN",
  "https://www.avazal.com"
);
const githubWebOrigin = providerOrigin(
  "LEDGER_GITHUB_WEB_ORIGIN",
  "https://github.com"
);

export const ledgerGithubOAuthConfig = Effect.gen(function* () {
  const credentials = Option.all(
    yield* Config.all({
      clientId: optionalString("LEDGER_GITHUB_CLIENT_ID"),
      clientSecret: optionalRedacted("LEDGER_GITHUB_CLIENT_SECRET"),
    })
  );
  if (Option.isNone(credentials)) {
    return Option.none();
  }
  return Option.some({
    ...credentials.value,
    siteOrigin: yield* ledgerSiteOrigin,
    webOrigin: yield* githubWebOrigin,
  });
}).pipe(Effect.orElseSucceed(() => Option.none()));

type LedgerGithubOAuthConfig = Option.Option.Value<
  Effect.Effect.Success<typeof ledgerGithubOAuthConfig>
>;

const callbackUrl = ({ siteOrigin }: LedgerGithubOAuthConfig) =>
  new URL(LEDGER_GITHUB_CALLBACK_PATH, siteOrigin).href;

export const githubPkceVerifier = () => randomBytes(32).toString("base64url");

export const githubLedgerAuthorizationUrl = (
  config: LedgerGithubOAuthConfig,
  { state, verifier }: { readonly state: string; readonly verifier: string }
) => {
  const url = new URL("/login/oauth/authorize", config.webOrigin);
  url.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: callbackUrl(config),
    state,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  }).toString();
  return url.href;
};

const GithubCodeResult = Schema.Union(
  Schema.Struct({ access_token: Schema.NonEmptyString }),
  Schema.Struct({ error: Schema.NonEmptyString })
);

export const exchangeGithubLedgerCode = (
  config: LedgerGithubOAuthConfig,
  { code, verifier }: { readonly code: string; readonly verifier: string }
) =>
  githubJson(
    new URL("/login/oauth/access_token", config.webOrigin).href,
    {
      method: "POST",
      headers: { accept: "application/json" },
      body: new URLSearchParams({
        client_id: config.clientId,
        client_secret: Redacted.value(config.clientSecret),
        redirect_uri: callbackUrl(config),
        code,
        code_verifier: verifier,
      }),
    },
    GithubCodeResult,
    [400, 401, 403]
  ).pipe(
    Effect.flatMap((result) =>
      "access_token" in result
        ? Effect.succeed(Redacted.make(result.access_token))
        : Effect.fail(new GithubAccessDenied())
    ),
    Effect.withSpan("GitHubApp.exchangeLedgerCode")
  );
