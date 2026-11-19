import { APIError, createAuthMiddleware, getOAuthState } from "better-auth/api";
import { github } from "better-auth/social-providers";
import { Redacted } from "effect";
import type { GithubConnectConfig } from "../config";

export const GITHUB_CONNECT_PROVIDER_ID = "github-connect";

export const githubConnectProvider = (config: GithubConnectConfig) => {
  const credentials = {
    clientId: config.clientId,
    clientSecret: Redacted.value(config.clientSecret),
  };
  const profile = github(credentials);
  return {
    ...credentials,
    providerId: GITHUB_CONNECT_PROVIDER_ID,
    ...(config.redirectUrl ? { redirectURI: config.redirectUrl } : {}),
    authorizationUrl: "https://github.com/login/oauth/authorize",
    tokenUrl: "https://github.com/login/oauth/access_token",
    scopes: ["offline_access"],
    disableSignUp: true,
    pkce: true,
    getUserInfo: async (tokens: Parameters<typeof profile.getUserInfo>[0]) => {
      if (!(await getOAuthState())?.link) {
        return null;
      }
      const info = await profile.getUserInfo(tokens);
      return info && { ...info.user, id: String(info.user.id) };
    },
  };
};

export const githubLinkOnly = createAuthMiddleware((ctx) => {
  if (
    (ctx.path === "/sign-in/oauth2" || ctx.path === "/sign-in/social") &&
    (ctx.body?.providerId ?? ctx.body?.provider) === GITHUB_CONNECT_PROVIDER_ID
  ) {
    throw new APIError("BAD_REQUEST", {
      message: "GitHub for work can only be linked to an existing account.",
    });
  }
  return Promise.resolve();
});
