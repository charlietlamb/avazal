import { AccountsConfig } from "@avazal/accounts/accounts-config";
import { createAccounts } from "@avazal/accounts/create-accounts";
import { Context, Effect, Layer, Runtime } from "effect";
import { LedgerApiConfig } from "../config";
import { AuthDatabase, authSchema, oauthModels } from "./auth-database";
import { MagicLinks } from "./magic-links";

export const LEDGER_SCOPES = [
  "ledger:read",
  "ledger:write",
  "links:decide",
  "triggers:write",
  "people:link",
  "offline_access",
];
export const ACCESS_TOKEN_PREFIX = "avl_at_";
const REFRESH_TOKEN_PREFIX = "avl_rt_";
const OAUTH_PAGE_PATH = "/oauth";

const makeLedgerAuth = Effect.gen(function* () {
  const database = yield* AuthDatabase;
  const { resource } = yield* LedgerApiConfig;
  const { url } = yield* AccountsConfig;
  const magicLinks = yield* MagicLinks;
  const run = Runtime.runPromise(yield* Effect.runtime<never>());
  return yield* createAccounts({
    database,
    schema: authSchema,
    issuer: {
      audiences: [resource],
      page: `${url}${OAUTH_PAGE_PATH}`,
      prefix: { access: ACCESS_TOKEN_PREFIX, refresh: REFRESH_TOKEN_PREFIX },
      schema: oauthModels,
      scopes: LEDGER_SCOPES,
    },
    organization: {},
    plugins: [],
    sendMagicLink: (link) => run(magicLinks.send(link)),
  });
});

export class LedgerAuth extends Context.Tag("@avazal/ledger-api/LedgerAuth")<
  LedgerAuth,
  Effect.Effect.Success<typeof makeLedgerAuth>
>() {}

export const LedgerAuthLive = Layer.effect(LedgerAuth, makeLedgerAuth);
