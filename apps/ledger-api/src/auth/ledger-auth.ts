import { AccountsConfig } from "@avazal/accounts/accounts-config";
import { createAccounts } from "@avazal/accounts/create-accounts";
import { githubAppConfig } from "@avazal/config/github-app";
import { ledgerGithubOAuthConfig } from "@avazal/config/github-ledger-oauth";
import { LEDGER_SCOPES } from "@avazal/ledger/schema/oauth-scopes";
import { genericOAuth } from "better-auth/plugins";
import { Context, Effect, Layer, Option } from "effect";
import { AUTH_PATH, LedgerApiConfig } from "../config";
import {
  AuthDatabase,
  accountModel,
  authSchema,
  oauthModels,
  verificationModel,
} from "./auth-database";
import {
  LEDGER_GITHUB_LINK_PATHS,
  ledgerGithubProvider,
} from "./github-provider";
import {
  LEDGER_LINEAR_CALLBACK_PATH,
  ledgerLinearConfig,
  ledgerLinearProvider,
} from "./linear-provider";

export const ACCESS_TOKEN_PREFIX = "avl_at_";
export const CLIENT_ID_PREFIX = "avl_ci_";
const REFRESH_TOKEN_PREFIX = "avl_rt_";
const OAUTH_PAGE_PATH = "/oauth/ledger";

const refuse = { before: () => Promise.resolve(false as const) };
const readOnly = { create: refuse, update: refuse, delete: refuse };

const makeLedgerAuth = Effect.gen(function* () {
  const database = yield* AuthDatabase;
  const { resource } = yield* LedgerApiConfig;
  const { url } = yield* AccountsConfig;
  const github = Option.all({
    oauth: yield* ledgerGithubOAuthConfig,
    app: yield* githubAppConfig,
  });
  const linear = yield* ledgerLinearConfig;
  return yield* createAccounts({
    database,
    schema: authSchema,
    issuer: {
      audiences: [resource],
      page: `${url}${OAUTH_PAGE_PATH}`,
      clients: { prefix: CLIENT_ID_PREFIX },
      prefix: { access: ACCESS_TOKEN_PREFIX, refresh: REFRESH_TOKEN_PREFIX },
      schema: oauthModels,
      scopes: LEDGER_SCOPES,
    },
    options: {
      basePath: AUTH_PATH,
      accountModel,
      disabledPaths: [...LEDGER_GITHUB_LINK_PATHS, LEDGER_LINEAR_CALLBACK_PATH],
      verification: verificationModel,
      session: { disableSessionRefresh: true, cookieCache: { enabled: false } },
      databaseHooks: { user: readOnly, session: readOnly },
    },
    plugins: [
      genericOAuth({
        config: [
          ...Option.match(github, {
            onNone: () => [],
            onSome: ({ oauth, app }) => [
              ledgerGithubProvider(oauth, app.apiOrigin),
            ],
          }),
          ...Option.match(linear, {
            onNone: () => [],
            onSome: (config) => [ledgerLinearProvider(config)],
          }),
        ],
      }),
    ],
  });
});

export class LedgerAuth extends Context.Tag("@avazal/ledger-api/LedgerAuth")<
  LedgerAuth,
  Effect.Effect.Success<typeof makeLedgerAuth>
>() {}

export const LedgerAuthLive = Layer.effect(LedgerAuth, makeLedgerAuth);
