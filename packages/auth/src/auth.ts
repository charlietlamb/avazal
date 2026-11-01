import { Billing } from "@avazal/billing/billing";
import { Database } from "@avazal/db/client";
import { schema } from "@avazal/db/schema";
import { Email } from "@avazal/email";
import { ac, roles } from "@avazal/schema/access/org-permissions";
import { scopesFor } from "@avazal/schema/deliverability";
import {
  DESKTOP_SCHEME,
  DEV_DESKTOP_SCHEME,
} from "@avazal/schema/desktop-bridge";
import { SIGN_IN_RESULT_PATH } from "@avazal/schema/errors";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { electron } from "@better-auth/electron";
import { type BetterAuthOptions, betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import {
  genericOAuth,
  magicLink,
  multiSession,
  organization,
} from "better-auth/plugins";
import { and, eq } from "drizzle-orm";
import {
  Context,
  Effect,
  Layer,
  Option,
  Redacted,
  Runtime,
  Schema,
} from "effect";
import { AccountHooks, LinkRejected } from "./account-hooks";
import { brandableDomain, brandColumns } from "./brand-profile";
import {
  CHAT_PROVIDER_IDS,
  chatLinkOrigins,
  chatProviders,
} from "./chat-providers";
import { AuthConfig, type GmailOAuthConfig } from "./config";
import { desktopLink } from "./desktop-link";
import { rememberDeviceSession } from "./device-session";
import {
  existingMember,
  makeEnsureMembership,
  makeResolveMember,
} from "./ensure-membership";
import { MemberLifecycle } from "./member-lifecycle";
import { membershipHooks } from "./membership-hooks";
import { membershipPlugin } from "./membership-plugin";
import { OrganizationBrand } from "./organization-brand";
import { OrganizationDeletion } from "./organization-deletion";
import { OrganizationSeeder } from "./organization-seeder";

export const GMAIL_PROVIDER_ID = "gmail";
const GMAIL_SCOPES = [...scopesFor(["mail"])];
const MEMBERSHIP_LIMIT = 1000;
const HANDOFF_SECONDS = 600;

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

type HookContext = Parameters<
  NonNullable<
    NonNullable<
      NonNullable<
        NonNullable<BetterAuthOptions["databaseHooks"]>["account"]
      >["create"]
    >["after"]
  >
>[1];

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
  const organizationDeletion = yield* OrganizationDeletion;
  const accountHooks = yield* AccountHooks;
  const organizationBrand = yield* OrganizationBrand;
  const memberLifecycle = yield* MemberLifecycle;
  const billing = yield* Billing;
  const runtime = yield* Effect.runtime<never>();
  const clock = yield* Effect.clock;

  const socialProviders: NonNullable<BetterAuthOptions["socialProviders"]> = {};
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
      prompt: "select_account",
    };
  }

  const resolveMember = makeResolveMember(
    db,
    makeEnsureMembership(db, () => auth.api)
  );
  const linkOrganization = async (userId: string, context: HookContext) => {
    const token = await context?.getSignedCookie(
      context.context.authCookies.sessionToken.name,
      context.context.secret
    );
    const [current] = token
      ? await db
          .select({ organizationId: schema.session.activeOrganizationId })
          .from(schema.session)
          .where(
            and(
              eq(schema.session.token, token),
              eq(schema.session.userId, userId)
            )
          )
      : [];
    const resolved = await resolveMember(userId, current?.organizationId);
    return resolved?.organizationId;
  };

  const brandWorkspace = (
    workspace: { readonly id: string; readonly name: string },
    creatorEmail: string
  ) => {
    const domain = brandableDomain({
      email: creatorEmail,
      name: workspace.name,
    });
    return (
      domain ? organizationBrand.lookup(domain) : Effect.succeedNone
    ).pipe(
      Effect.flatMap(
        Option.match({
          onNone: () => Effect.void,
          onSome: (brand) =>
            Effect.tryPromise(async () => {
              const context = await auth.$context;
              await context.adapter.update({
                model: "organization",
                where: [{ field: "id", value: workspace.id }],
                update: {
                  ...brandColumns(brand),
                  name: brand.title ?? workspace.name,
                },
              });
            }),
        })
      ),
      Effect.catchAll((error) =>
        Effect.logWarning("workspace brand not saved").pipe(
          Effect.annotateLogs({ reason: String(error) })
        )
      ),
      Effect.annotateLogs({ organizationId: workspace.id })
    );
  };

  const auth = betterAuth({
    baseURL: config.url,
    trustedOrigins: [
      ...config.trustedOrigins,
      ...Object.values(chatLinkOrigins(config)),
      `${DESKTOP_SCHEME}:/`,
      `${DEV_DESKTOP_SCHEME}:/`,
    ],
    onAPIError: { errorURL: new URL(SIGN_IN_RESULT_PATH, config.url).href },
    advanced: {
      cookiePrefix: "avazal",
    },
    account: {
      encryptOAuthTokens: true,
      accountLinking: {
        allowDifferentEmails: true,
        updateUserInfoOnLink: true,
      },
    },
    databaseHooks: {
      account: {
        create: {
          after: (linked, context) =>
            accountHooks
              .onLinked(linked, () => linkOrganization(linked.userId, context))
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
          after: (account, context) =>
            accountHooks
              .onUpdated(account, () =>
                linkOrganization(account.userId, context)
              )
              .catch(rejectLink),
        },
        delete: { before: (account) => accountHooks.onUnlinking(account) },
      },
      session: {
        create: {
          before: async (session) => ({
            data: {
              ...session,
              activeOrganizationId:
                (await existingMember(db, session.userId))?.organizationId ??
                null,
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
        config: [
          ...(config.gmail ? [gmailProvider(config.gmail)] : []),
          ...chatProviders(config),
        ],
      }),
      organization({
        ac,
        roles,
        allowUserToCreateOrganization: false,
        disableOrganizationDeletion: true,
        membershipLimit: MEMBERSHIP_LIMIT,
        requireEmailVerificationOnInvitation: true,
        cancelPendingInvitationsOnReInvite: true,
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
          ...membershipHooks(memberLifecycle),
          beforeCreateInvitation: async ({ organization: org }) => {
            if (!(await Effect.runPromise(billing.hasAccess({ id: org.id })))) {
              throw new APIError("FORBIDDEN", {
                code: "ACCESS_PENDING",
                message: "Invites open once your workspace is approved",
              });
            }
          },
          afterCreateOrganization: async ({ organization: org, user }) => {
            await Effect.runPromise(
              billing.register({
                id: org.id,
                name: org.name,
                email: user.email,
              })
            );
            await organizationSeeder.seed(org.id);
            Runtime.runFork(runtime)(brandWorkspace(org, user.email));
          },
          beforeDeleteOrganization: ({ organization: org }) =>
            organizationDeletion.beforeDelete(org.id),
        },
      }),
      magicLink({
        sendMagicLink: ({ email: to, url }) =>
          Effect.runPromise(email.sendMagicLink({ email: to, url })),
      }),
      membershipPlugin(memberLifecycle),
      multiSession(),
      rememberDeviceSession(),
      electron({
        cookiePrefix: "avazal",
        codeExpiresIn: HANDOFF_SECONDS,
        redirectCookieExpiresIn: HANDOFF_SECONDS,
      }),
      desktopLink({
        linkOrigins: chatLinkOrigins(config),
        now: () => clock.unsafeCurrentTimeMillis(),
        providerIds: [GMAIL_PROVIDER_ID, ...CHAT_PROVIDER_IDS],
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
