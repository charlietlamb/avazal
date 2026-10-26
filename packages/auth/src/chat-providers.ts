import type { ChatProviderId } from "@avazal/schema/chat-ids";
import { exchangeCode, identify } from "@avazal/slack/oauth";
import { authorizationParams } from "@avazal/slack/scopes";
import { SLACK_PROVIDER_ID } from "@avazal/slack/wire";
import { FetchHttpClient, type HttpClient } from "@effect/platform";
import type { GenericOAuthConfig } from "better-auth/plugins";
import { Effect, Redacted } from "effect";
import type { AuthConfigShape, SlackOAuthConfig } from "./config";

const run = <A, E>(effect: Effect.Effect<A, E, HttpClient.HttpClient>) =>
  Effect.runPromise(effect.pipe(Effect.provide(FetchHttpClient.layer)));

const slackProvider = (slack: SlackOAuthConfig): GenericOAuthConfig => ({
  providerId: SLACK_PROVIDER_ID,
  clientId: slack.clientId,
  clientSecret: Redacted.value(slack.clientSecret),
  authorizationUrl: slack.authorizationUrl,
  tokenUrl: slack.tokenUrl,
  scopes: [],
  authorizationUrlParams: authorizationParams(),
  pkce: true,
  disableSignUp: true,
  ...(slack.redirectUrl ? { redirectURI: slack.redirectUrl } : {}),
  getToken: ({ code, redirectURI, codeVerifier }) =>
    run(
      exchangeCode({
        clientId: slack.clientId,
        clientSecret: Redacted.value(slack.clientSecret),
        code,
        codeVerifier,
        redirectUri: slack.redirectUrl ?? redirectURI,
        tokenUrl: slack.tokenUrl,
      }).pipe(
        Effect.map((access) => ({
          accessToken: access.authed_user.access_token,
          tokenType: access.authed_user.token_type,
          scopes: (access.authed_user.scope ?? "")
            .split(",")
            .filter((scope) => scope.length > 0),
        }))
      )
    ),
  getUserInfo: (tokens) =>
    tokens.accessToken === undefined
      ? Promise.resolve(null)
      : run(
          identify(slack.apiUrl, tokens.accessToken).pipe(
            Effect.map((identity) => ({
              id: identity.id,
              email: identity.email,
              name: identity.name,
              image: identity.image,
              emailVerified: true,
            }))
          )
        ),
  mapProfileToUser: () => ({}),
});

export const CHAT_PROVIDER_IDS: ReadonlySet<string> = new Set([
  SLACK_PROVIDER_ID,
]);

export const chatProviders = (config: AuthConfigShape) =>
  config.slack ? [slackProvider(config.slack)] : [];

export const connectableChatProviders = (
  config: AuthConfigShape
): readonly ChatProviderId[] => (config.slack ? [SLACK_PROVIDER_ID] : []);

export const chatLinkOrigins = (
  config: AuthConfigShape
): Readonly<Record<string, string>> =>
  config.slack?.redirectUrl
    ? { [SLACK_PROVIDER_ID]: new URL(config.slack.redirectUrl).origin }
    : {};
