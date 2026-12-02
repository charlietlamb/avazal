import { createHash } from "node:crypto";
import { API_ORIGIN } from "@avazal/schema/public/endpoints";
import {
  mcpResource,
  OAUTH_ACCESS_TOKEN_PREFIX,
  OAUTH_PAGE_PATH,
  OAUTH_REFRESH_TOKEN_PREFIX,
  OAUTH_SCOPES,
} from "@avazal/schema/public/oauth";
import { oauthProvider } from "@better-auth/oauth-provider";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { DAY_SECONDS } from "../agents/agent-key-options";

const CODE_SECONDS = 600;
const ACCESS_TOKEN_SECONDS = 3600;
const REFRESH_TOKEN_DAYS = 30;

export const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("base64url");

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
] as const;

const organizationOf = (session: Record<string, unknown>) =>
  typeof session.activeOrganizationId === "string"
    ? session.activeOrganizationId
    : undefined;

const organizationRequired = () =>
  new APIError("FORBIDDEN", {
    error: "access_denied",
    error_description: "Join an Avazal workspace before connecting apps",
  });

export const mcpProvider = (webOrigin: string) => {
  const page = `${webOrigin}${OAUTH_PAGE_PATH}`;
  const provider = oauthProvider({
    loginPage: page,
    consentPage: page,
    scopes: OAUTH_SCOPES,
    grantTypes: ["authorization_code", "refresh_token"],
    validAudiences: [
      mcpResource(API_ORIGIN),
      ...(new URL(webOrigin).protocol === "http:"
        ? [mcpResource(webOrigin)]
        : []),
    ],
    codeExpiresIn: CODE_SECONDS,
    accessTokenExpiresIn: ACCESS_TOKEN_SECONDS,
    refreshTokenExpiresIn: REFRESH_TOKEN_DAYS * DAY_SECONDS,
    allowDynamicClientRegistration: true,
    allowUnauthenticatedClientRegistration: true,
    allowPublicClientPrelogin: true,
    disableJwtPlugin: true,
    storeTokens: { hash: hashToken },
    prefix: {
      opaqueAccessToken: OAUTH_ACCESS_TOKEN_PREFIX,
      refreshToken: OAUTH_REFRESH_TOKEN_PREFIX,
    },
    postLogin: {
      page,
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
          matcher: ({ path }) => path === "/oauth2/token",
          handler: createAuthMiddleware((ctx) => {
            if (!ctx.body?.resource) {
              throw new APIError("BAD_REQUEST", {
                error: "invalid_target",
                error_description: "The MCP resource is required",
              });
            }
            return Promise.resolve();
          }),
        },
        ...provider.hooks.before,
      ],
    },
  } satisfies typeof provider;
};
