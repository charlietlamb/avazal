import { AccountsConfig } from "@avazal/accounts/accounts-config";
import { createAccounts } from "@avazal/accounts/create-accounts";
import { Context, Effect, Layer } from "effect";
import { AUTH_PATH, LedgerApiConfig } from "../config";
import {
  AuthDatabase,
  authSchema,
  oauthModels,
  verificationModel,
} from "./auth-database";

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
const OAUTH_PAGE_PATH = "/oauth/ledger";

const refuse = { before: () => Promise.resolve(false as const) };
const readOnly = { create: refuse, update: refuse, delete: refuse };

const makeLedgerAuth = Effect.gen(function* () {
  const database = yield* AuthDatabase;
  const { resource } = yield* LedgerApiConfig;
  const { url } = yield* AccountsConfig;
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
    options: {
      basePath: AUTH_PATH,
      verification: verificationModel,
      session: { disableSessionRefresh: true, cookieCache: { enabled: false } },
      databaseHooks: { user: readOnly, session: readOnly },
    },
    plugins: [],
  });
});

export class LedgerAuth extends Context.Tag("@avazal/ledger-api/LedgerAuth")<
  LedgerAuth,
  Effect.Effect.Success<typeof makeLedgerAuth>
>() {}

export const LedgerAuthLive = Layer.effect(LedgerAuth, makeLedgerAuth);
