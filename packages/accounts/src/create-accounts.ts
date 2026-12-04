import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import {
  type BetterAuthOptions,
  type BetterAuthPlugin,
  betterAuth,
} from "better-auth";
import {
  magicLink,
  type OrganizationOptions,
  organization,
} from "better-auth/plugins";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { Effect, Redacted } from "effect";
import { AccountsConfig, type AccountsConfigShape } from "./accounts-config";
import {
  OAUTH_CLOSED_PATHS,
  type OAuthIssuer,
  oauthIssuer,
} from "./oauth/oauth-issuer";
import { existingMember } from "./organizations/member-rows";

const DAY_SECONDS = 86_400;
const SESSION_DAYS = 30;
const SESSION_CACHE_SECONDS = 60;
const MEMBERSHIP_LIMIT = 1000;

export interface MagicLink {
  readonly email: string;
  readonly url: string;
}

type ProductOptions = Omit<
  BetterAuthOptions,
  | "account"
  | "advanced"
  | "baseURL"
  | "database"
  | "plugins"
  | "secret"
  | "session"
  | "trustedOrigins"
> & { readonly trustedOrigins?: string[] };

export interface AccountsSpec<
  Organization extends OrganizationOptions,
  Plugins extends BetterAuthPlugin[],
> {
  readonly database: NodePgDatabase<Record<string, unknown>>;
  readonly issuer: OAuthIssuer;
  readonly options?: ProductOptions;
  readonly organization: Organization;
  readonly plugins: Plugins;
  readonly schema: Record<string, unknown>;
  readonly sendMagicLink: (link: MagicLink) => Promise<void>;
}

const cachedOnlyWithOrganization = (session: Record<string, unknown>) =>
  session.activeOrganizationId ? "1" : crypto.randomUUID();

const googleSignIn = ({ google }: AccountsConfigShape) =>
  google
    ? {
        google: {
          clientId: google.clientId,
          clientSecret: Redacted.value(google.clientSecret),
          prompt: "select_account" as const,
          ...(google.redirectUri ? { redirectURI: google.redirectUri } : {}),
        },
      }
    : {};

export const createAccounts = <
  Organization extends OrganizationOptions,
  Plugins extends BetterAuthPlugin[],
>(
  spec: AccountsSpec<Organization, Plugins>
) =>
  Effect.map(AccountsConfig, (config) => {
    const { databaseHooks, disabledPaths, socialProviders, trustedOrigins } =
      spec.options ?? {};
    return betterAuth({
      ...spec.options,
      baseURL: config.url,
      secret: Redacted.value(config.secret),
      trustedOrigins: [...config.trustedOrigins, ...(trustedOrigins ?? [])],
      disabledPaths: [...(disabledPaths ?? []), ...OAUTH_CLOSED_PATHS],
      advanced: { cookiePrefix: "avazal" },
      session: {
        expiresIn: SESSION_DAYS * DAY_SECONDS,
        updateAge: DAY_SECONDS,
        cookieCache: {
          enabled: true,
          maxAge: SESSION_CACHE_SECONDS,
          version: cachedOnlyWithOrganization,
        },
      },
      account: {
        encryptOAuthTokens: true,
        accountLinking: {
          allowDifferentEmails: true,
          updateUserInfoOnLink: true,
        },
      },
      databaseHooks: {
        ...databaseHooks,
        session: {
          ...databaseHooks?.session,
          create: {
            ...databaseHooks?.session?.create,
            before: async (session) => ({
              data: {
                ...session,
                activeOrganizationId:
                  (await existingMember(spec.database, session.userId))
                    ?.organizationId ?? null,
              },
            }),
          },
        },
      },
      database: drizzleAdapter(spec.database, {
        provider: "pg",
        schema: spec.schema,
      }),
      socialProviders: { ...googleSignIn(config), ...socialProviders },
      plugins: [
        organization({
          allowUserToCreateOrganization: false,
          disableOrganizationDeletion: true,
          membershipLimit: MEMBERSHIP_LIMIT,
          requireEmailVerificationOnInvitation: true,
          cancelPendingInvitationsOnReInvite: true,
          ...spec.organization,
        }),
        magicLink({ sendMagicLink: spec.sendMagicLink }),
        oauthIssuer(spec.issuer),
        ...spec.plugins,
      ],
    });
  });
