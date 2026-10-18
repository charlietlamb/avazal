import { Database } from "@avazal/db/client";
import { member, schema } from "@avazal/db/schema";
import { Email } from "@avazal/email";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { genericOAuth, magicLink, organization } from "better-auth/plugins";
import { asc, eq } from "drizzle-orm";
import { Context, Effect, Layer, Redacted } from "effect";
import { AccountHooks } from "./account-hooks";
import { AuthConfig, type GmailOAuthConfig } from "./config";
import { OrganizationSeeder } from "./organization-seeder";

export const GMAIL_PROVIDER_ID = "gmail";
const GMAIL_SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/gmail.modify",
];

const gmailProvider = (gmail: GmailOAuthConfig) => ({
  providerId: GMAIL_PROVIDER_ID,
  clientId: gmail.clientId,
  clientSecret: Redacted.value(gmail.clientSecret),
  authorizationUrl: gmail.authorizationUrl,
  tokenUrl: gmail.tokenUrl,
  userInfoUrl: gmail.userInfoUrl,
  scopes: GMAIL_SCOPES,
  accessType: "offline",
  prompt: "consent" as const,
  pkce: true,
  disableSignUp: true,
  mapProfileToUser: (profile: Record<string, unknown>) => ({
    name: String(profile.name ?? profile.email ?? ""),
  }),
});

const makeAuth = Effect.gen(function* () {
  const config = yield* AuthConfig;
  const db = yield* Database;
  const email = yield* Email;
  const organizationSeeder = yield* OrganizationSeeder;
  const accountHooks = yield* AccountHooks;

  const socialProviders: Record<
    string,
    { clientId: string; clientSecret: string }
  > = {};
  if (config.github) {
    socialProviders.github = {
      clientId: config.github.clientId,
      clientSecret: Redacted.value(config.github.clientSecret),
    };
  }
  if (config.google) {
    socialProviders.google = {
      clientId: config.google.clientId,
      clientSecret: Redacted.value(config.google.clientSecret),
    };
  }

  const findFirstOrganizationId = async (userId: string) => {
    const rows = await db
      .select({ organizationId: member.organizationId })
      .from(member)
      .where(eq(member.userId, userId))
      .orderBy(asc(member.createdAt))
      .limit(1);
    return rows[0]?.organizationId;
  };

  return betterAuth({
    baseURL: config.url,
    trustedOrigins: [...config.trustedOrigins],
    advanced: {
      cookiePrefix: "avazal",
    },
    account: {
      encryptOAuthTokens: true,
      accountLinking: { allowDifferentEmails: true },
    },
    databaseHooks: {
      account: {
        create: { after: (account) => accountHooks.onLinked(account) },
        update: { after: (account) => accountHooks.onUpdated(account) },
        delete: { before: (account) => accountHooks.onUnlinking(account) },
      },
      session: {
        create: {
          before: async (session) => ({
            data: {
              ...session,
              activeOrganizationId: await findFirstOrganizationId(
                session.userId
              ),
            },
          }),
        },
      },
    },
    database: drizzleAdapter(db, {
      provider: "pg",
      schema,
    }),
    emailAndPassword: {
      enabled: true,
    },
    socialProviders,
    plugins: [
      ...(config.gmail
        ? [genericOAuth({ config: [gmailProvider(config.gmail)] })]
        : []),
      organization({
        organizationHooks: {
          afterCreateOrganization: async ({ organization: org }) => {
            await organizationSeeder.seed(org.id);
          },
        },
      }),
      magicLink({
        sendMagicLink: ({ email: to, url }) =>
          Effect.runPromise(email.sendMagicLink({ email: to, url })),
      }),
    ],
    secret: Redacted.value(config.secret),
  });
});

export type AuthInstance = Effect.Effect.Success<typeof makeAuth>;

export class Auth extends Context.Tag("@avazal/auth/Auth")<
  Auth,
  AuthInstance
>() {}

export const AuthLive = Layer.effect(Auth, makeAuth);
