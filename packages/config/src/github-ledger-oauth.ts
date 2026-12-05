import { Config, Effect, Option } from "effect";
import { optionalRedacted, optionalString, providerOrigin } from "./config";

export const LEDGER_GITHUB_STATE_PREFIX = "ledger_";
export const LEDGER_GITHUB_SETUP_PATH = "/api/ledger/github/setup";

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

export type LedgerGithubOAuthConfig = Option.Option.Value<
  Effect.Effect.Success<typeof ledgerGithubOAuthConfig>
>;
