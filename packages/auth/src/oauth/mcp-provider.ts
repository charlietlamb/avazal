import { createHash } from "node:crypto";
import {
  OAUTH_ACCESS_TOKEN_PREFIX,
  OAUTH_PAGE_PATH,
  OAUTH_REFRESH_TOKEN_PREFIX,
  OAUTH_SCOPES,
} from "@avazal/schema/public/oauth";
import { getCurrentAuthContext } from "@better-auth/core/context";
import { oauthProvider } from "@better-auth/oauth-provider";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { generateRandomString } from "better-auth/crypto";
import { DAY_SECONDS } from "../agents/agent-key-options";
import type { AuthConfigShape } from "../config";
import { tagAudience } from "./audience-tag";
import { mcpAudiences } from "./mcp-audiences";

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

const resourceRequired = () =>
  new APIError("BAD_REQUEST", {
    error: "invalid_target",
    error_description: "The MCP resource is required",
  });

const resourceOf = (body: unknown) => {
  const resource =
    typeof body === "object" && body !== null && "resource" in body
      ? body.resource
      : undefined;
  if (typeof resource !== "string" || resource.length === 0) {
    throw resourceRequired();
  }
  return resource;
};

const audienceTaggedToken = async () => {
  const { body } = await getCurrentAuthContext();
  return tagAudience(generateRandomString(32, "A-Z", "a-z"), resourceOf(body));
};

export const mcpProvider = (
  config: Pick<AuthConfigShape, "origins" | "url">
) => {
  const page = `${config.url}${OAUTH_PAGE_PATH}`;
  const provider = oauthProvider({
    loginPage: page,
    consentPage: page,
    scopes: OAUTH_SCOPES,
    grantTypes: ["authorization_code", "refresh_token"],
    validAudiences: mcpAudiences(config),
    codeExpiresIn: CODE_SECONDS,
    accessTokenExpiresIn: ACCESS_TOKEN_SECONDS,
    refreshTokenExpiresIn: REFRESH_TOKEN_DAYS * DAY_SECONDS,
    allowDynamicClientRegistration: true,
    allowUnauthenticatedClientRegistration: true,
    allowPublicClientPrelogin: true,
    disableJwtPlugin: true,
    storeTokens: { hash: hashToken },
    generateOpaqueAccessToken: audienceTaggedToken,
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
            resourceOf(ctx.body);
            return Promise.resolve();
          }),
        },
        ...provider.hooks.before,
      ],
    },
  } satisfies typeof provider;
};
