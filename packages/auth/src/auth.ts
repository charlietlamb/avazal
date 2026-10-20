import { Database } from "@avazal/db/client";
import { schema } from "@avazal/db/schema";
import { Email } from "@avazal/email";
import { scopesFor } from "@avazal/schema/deliverability";
import { SIGN_IN_RESULT_PATH } from "@avazal/schema/errors";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { genericOAuth, magicLink, organization } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import { Context, Effect, Layer, Option, Redacted, Schema } from "effect";
import { AccountHooks, LinkRejected } from "./account-hooks";
import { AuthConfig, type GmailOAuthConfig } from "./config";
import { makeEnsureMembership } from "./ensure-membership";
import { OrganizationSeeder } from "./organization-seeder";

export const GMAIL_PROVIDER_ID = "gmail";
const GMAIL_SCOPES = [...scopesFor(["mail"])];

const gmailProvider = (gmail: GmailOAuthConfig) => ({
  providerId: GMAIL_PROVIDER_ID,
  clientId: gmail.clientId,
  clientSecret: Redacted.value(gmail.clientSecret),
  authorizationUrl: gmail.authorizationUrl,
  tokenUrl: gmail.tokenUrl,
  userInfoUrl: gmail.userInfoUrl,
  scopes: GMAIL_SCOPES,
  authorizationUrlParams: { include_granted_scopes: "true" },
  accessType: "offline",
  prompt: "consent" as const,
  pkce: true,
  disableSignUp: true,
  mapProfileToUser: (profile: Record<string, unknown>) => ({
    name: String(profile.name ?? profile.email ?? ""),
  }),
});

const rejectLink = (error: unknown): never => {
  throw new APIError("UNPROCESSABLE_ENTITY", {
    code: error instanceof LinkRejected ? error.code : "mailbox_not_created",
    message: "The mailbox could not be set up",
  });
};

const isWrongAccount = (error: unknown) =>
  error instanceof LinkRejected && error.code === "wrong_account";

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

  const ensureMembership = makeEnsureMembership(db, () => auth.api);

  const auth = betterAuth({
    baseURL: config.url,
    trustedOrigins: [...config.trustedOrigins],
    onAPIError: { errorURL: new URL(SIGN_IN_RESULT_PATH, config.url).href },
    advanced: {
      cookiePrefix: "avazal",
    },
    account: {
      encryptOAuthTokens: true,
      accountLinking: { allowDifferentEmails: true },
    },
    databaseHooks: {
      account: {
        create: {
          after: (linked) =>
            accountHooks
              .onLinked(linked, () => ensureMembership(linked.userId))
              .catch(async (error: unknown) => {
                if (isWrongAccount(error)) {
                  await db
                    .delete(schema.account)
                    .where(eq(schema.account.id, linked.id));
                }
                return rejectLink(error);
              }),
        },
        update: {
          after: (account) =>
            accountHooks
              .onUpdated(account, () => ensureMembership(account.userId))
              .catch(rejectLink),
        },
        delete: { before: (account) => accountHooks.onUnlinking(account) },
      },
      session: {
        create: {
          before: async (session) => ({
            data: {
              ...session,
              activeOrganizationId: await ensureMembership(session.userId),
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
      genericOAuth({
        config: config.gmail ? [gmailProvider(config.gmail)] : [],
      }),
      organization({
        schema: {
          organization: {
            additionalFields: {
              autoJoinDomain: { type: "string", required: false, input: false },
            },
          },
        },
        sendInvitationEmail: ({ id, email: to, organization: org, inviter }) =>
          Effect.runPromise(
            email.sendInvitation({
              email: to,
              inviterName: inviter.user.name || inviter.user.email,
              organizationName: org.name,
              url: `${config.url}/accept-invite/${id}`,
            })
          ),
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
  return auth;
});

export type AuthInstance = Effect.Effect.Success<typeof makeAuth>;

const StoredState = Schema.parseJson(
  Schema.Struct({ errorURL: Schema.optional(Schema.String) })
);

export const consentErrorUrl = async (
  auth: Pick<AuthInstance, "$context">,
  state: string
) => {
  const context = await auth.$context;
  const stored = await context.internalAdapter.findVerificationValue(state);
  return stored
    ? Option.getOrUndefined(
        Schema.decodeUnknownOption(StoredState)(stored.value)
      )?.errorURL
    : undefined;
};

export class Auth extends Context.Tag("@avazal/auth/Auth")<
  Auth,
  AuthInstance
>() {}

export const AuthLive = Layer.effect(Auth, makeAuth);
