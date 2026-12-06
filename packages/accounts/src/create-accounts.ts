import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import {
  type BetterAuthOptions,
  type BetterAuthPlugin,
  betterAuth,
} from "better-auth";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { Effect, Redacted } from "effect";
import { AccountsConfig } from "./accounts-config";
import {
  OAUTH_CLOSED_PATHS,
  type OAuthIssuer,
  oauthIssuer,
} from "./oauth/oauth-issuer";

const DAY_SECONDS = 86_400;
const SESSION_DAYS = 30;
const SESSION_CACHE_SECONDS = 60;

type ProductOptions = Omit<
  BetterAuthOptions,
  | "account"
  | "advanced"
  | "baseURL"
  | "database"
  | "plugins"
  | "secret"
  | "trustedOrigins"
> & {
  readonly accountModel?: string;
  readonly trustedOrigins?: string[];
};

interface AccountsSpec<Plugins extends BetterAuthPlugin[]> {
  readonly database: NodePgDatabase<Record<string, unknown>>;
  readonly issuer: OAuthIssuer;
  readonly options?: ProductOptions;
  readonly plugins: Plugins;
  readonly schema: Record<string, unknown>;
}

const cachedOnlyWithOrganization = (session: Record<string, unknown>) =>
  session.activeOrganizationId ? "1" : crypto.randomUUID();

export const createAccounts = <Plugins extends BetterAuthPlugin[]>(
  spec: AccountsSpec<Plugins>
) =>
  Effect.map(AccountsConfig, (config) => {
    const { accountModel, disabledPaths, session, trustedOrigins, ...options } =
      spec.options ?? {};
    return betterAuth({
      ...options,
      baseURL: config.url,
      secret: Redacted.value(config.secret),
      trustedOrigins: [...config.trustedOrigins, ...(trustedOrigins ?? [])],
      disabledPaths: [...(disabledPaths ?? []), ...OAUTH_CLOSED_PATHS],
      advanced: { cookiePrefix: "avazal" },
      session: {
        expiresIn: SESSION_DAYS * DAY_SECONDS,
        updateAge: DAY_SECONDS,
        freshAge: 0,
        cookieCache: {
          enabled: true,
          maxAge: SESSION_CACHE_SECONDS,
          version: cachedOnlyWithOrganization,
        },
        additionalFields: {
          activeOrganizationId: {
            type: "string",
            required: false,
            input: false,
          },
        },
        ...session,
      },
      account: {
        ...(accountModel ? { modelName: accountModel } : {}),
        encryptOAuthTokens: true,
        accountLinking: {
          allowDifferentEmails: true,
          updateUserInfoOnLink: true,
        },
      },
      database: drizzleAdapter(spec.database, {
        provider: "pg",
        schema: spec.schema,
      }),
      plugins: [oauthIssuer(spec.issuer), ...spec.plugins],
    });
  });
