import { type OAuthOptions, oauthProvider } from "@better-auth/oauth-provider";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { generateRandomString } from "better-auth/crypto";
import {
  carriesContinuation,
  type IssuerClients,
  issuerBinding,
} from "./issuer-binding";
import { hashToken } from "./token-hash";

const CODE_SECONDS = 600;
const ACCESS_TOKEN_SECONDS = 3600;
const REFRESH_TOKEN_SECONDS = 30 * 86_400;

export const OAUTH_CLOSED_PATHS = [
  "/oauth2/create-client",
  "/oauth2/get-client",
  "/oauth2/get-clients",
  "/oauth2/update-client",
  "/oauth2/delete-client",
  "/oauth2/client/rotate-secret",
  "/oauth2/get-consent",
  "/oauth2/get-consents",
  "/oauth2/update-consent",
  "/oauth2/delete-consent",
  "/oauth2/userinfo",
  "/oauth2/end-session",
  "/admin/oauth2/create-client",
  "/admin/oauth2/update-client",
];

export interface OAuthIssuer {
  readonly audiences: string[];
  readonly clients: IssuerClients;
  readonly generateOpaqueAccessToken?: () => Promise<string>;
  readonly page: string;
  readonly prefix: { readonly access: string; readonly refresh: string };
  readonly schema?: OAuthOptions["schema"];
  readonly scopes: string[];
}

const organizationOf = (session: Record<string, unknown>) =>
  typeof session.activeOrganizationId === "string"
    ? session.activeOrganizationId
    : undefined;

const organizationRequired = () =>
  new APIError("FORBIDDEN", {
    error: "access_denied",
    error_description: "Join an Avazal workspace before connecting apps",
  });

const resourceRequired = () =>
  new APIError("BAD_REQUEST", {
    error: "invalid_target",
    error_description: "The MCP resource is required",
  });

const foreignRefreshToken = () =>
  new APIError("BAD_REQUEST", {
    error: "invalid_grant",
    error_description: "The refresh token was not issued here",
  });

const field = (body: unknown, name: string) =>
  typeof body === "object" && body !== null && name in body
    ? (body as Record<string, unknown>)[name]
    : undefined;

export const requiredResource = (body: unknown) => {
  const resource = field(body, "resource");
  if (typeof resource !== "string" || resource.length === 0) {
    throw resourceRequired();
  }
  return resource;
};

const ownRefreshToken = (body: unknown, prefix: string) => {
  const token = field(body, "refresh_token");
  if (
    field(body, "grant_type") === "refresh_token" &&
    !(typeof token === "string" && token.startsWith(prefix))
  ) {
    throw foreignRefreshToken();
  }
};

const skipResume = createAuthMiddleware(() => Promise.resolve(undefined));

export const oauthIssuer = (issuer: OAuthIssuer) => {
  const binding = issuerBinding(issuer.clients);
  const provider = oauthProvider({
    loginPage: issuer.page,
    consentPage: issuer.page,
    scopes: issuer.scopes,
    grantTypes: ["authorization_code", "refresh_token"],
    validAudiences: issuer.audiences,
    codeExpiresIn: CODE_SECONDS,
    accessTokenExpiresIn: ACCESS_TOKEN_SECONDS,
    refreshTokenExpiresIn: REFRESH_TOKEN_SECONDS,
    allowDynamicClientRegistration: true,
    allowUnauthenticatedClientRegistration: true,
    allowPublicClientPrelogin: true,
    disableJwtPlugin: true,
    storeTokens: { hash: hashToken },
    generateClientId: () =>
      `${issuer.clients.prefix}${generateRandomString(32, "a-z", "A-Z")}`,
    ...(issuer.generateOpaqueAccessToken
      ? { generateOpaqueAccessToken: issuer.generateOpaqueAccessToken }
      : {}),
    ...(issuer.schema ? { schema: issuer.schema } : {}),
    prefix: {
      opaqueAccessToken: issuer.prefix.access,
      refreshToken: issuer.prefix.refresh,
    },
    postLogin: {
      page: issuer.page,
      shouldRedirect: ({ session }) => organizationOf(session) === undefined,
      consentReferenceId: ({ session }) => {
        const organizationId = organizationOf(session);
        if (organizationId === undefined) {
          throw organizationRequired();
        }
        return organizationId;
      },
    },
  });
  return {
    ...provider,
    hooks: {
      ...provider.hooks,
      before: [
        {
          matcher: ({ body }) => carriesContinuation(body),
          handler: createAuthMiddleware((ctx) => binding.body(ctx.body)),
        },
        {
          matcher: ({ path }) => path === "/oauth2/token",
          handler: createAuthMiddleware((ctx) => {
            requiredResource(ctx.body);
            ownRefreshToken(ctx.body, issuer.prefix.refresh);
            return Promise.resolve();
          }),
        },
        ...provider.hooks.before,
      ],
      after: provider.hooks.after.map((hook) => ({
        ...hook,
        handler: Object.assign(
          async (ctx: Parameters<typeof hook.handler>[0]) =>
            ((await binding.ownsPersisted()) ? hook.handler : skipResume)(ctx),
          hook.handler
        ),
      })),
    },
  } satisfies typeof provider;
};
