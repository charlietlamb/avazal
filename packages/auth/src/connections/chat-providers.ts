import type { ChatProviderId } from "@avazal/schema/chat/ids";
import { scopeList } from "@avazal/schema/providers/oauth-scope";
import { exchangeCode, identify, revokeToken } from "@avazal/slack/auth/oauth";
import {
  BotIdentity,
  exchangeBotCode,
  identifyBot,
} from "@avazal/slack/auth/oauth-bot";
import {
  authorizationParams,
  CONNECT_BOT_SCOPES,
  SLACK_CONNECT_PROVIDER_ID,
} from "@avazal/slack/auth/scopes";
import { SLACK_PROVIDER_ID } from "@avazal/slack/transport/wire";
import { FetchHttpClient, type HttpClient } from "@effect/platform";
import { APIError } from "better-auth/api";
import type { GenericOAuthConfig } from "better-auth/plugins";
import { Clock, Effect, Redacted, Schema } from "effect";
import type { AuthConfigShape, SlackOAuthConfig } from "../config";

export type RunPromise = <A, E>(effect: Effect.Effect<A, E>) => Promise<A>;

type RunHttp = <A, E>(
  effect: Effect.Effect<A, E, HttpClient.HttpClient>
) => Promise<A>;

const withFetch =
  (runPromise: RunPromise): RunHttp =>
  (effect) =>
    runPromise(effect.pipe(Effect.provide(FetchHttpClient.layer)));

const SLACK_GUEST_MESSAGE = "Slack guest accounts can't connect to Avazal yet";

const refuseGuest = (run: RunHttp, apiUrl: string, token: string) =>
  run(
    revokeToken(apiUrl, token).pipe(
      Effect.catchAll((error) =>
        Effect.logWarning("slack guest token not revoked").pipe(
          Effect.annotateLogs({ reason: error.reason })
        )
      )
    )
  ).then(() => {
    throw new APIError("FORBIDDEN", {
      code: "SLACK_GUEST",
      message: SLACK_GUEST_MESSAGE,
    });
  });

const slackProvider = (
  slack: SlackOAuthConfig,
  run: RunHttp
): GenericOAuthConfig => ({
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
          scopes: scopeList(access.authed_user.scope),
        }))
      )
    ),
  getUserInfo: (tokens) =>
    tokens.accessToken === undefined
      ? Promise.resolve(null)
      : run(identify(slack.apiUrl, tokens.accessToken)).then((identity) =>
          identity.guest
            ? refuseGuest(run, slack.apiUrl, tokens.accessToken ?? "")
            : {
                id: identity.id,
                email: identity.email,
                name: identity.name,
                image: identity.image,
                emailVerified: false,
              }
        ),
  mapProfileToUser: () => ({}),
});

const connectRedirectUrl = (slack: SlackOAuthConfig) =>
  slack.redirectUrl
    ? new URL(
        `/api/auth/oauth2/callback/${SLACK_CONNECT_PROVIDER_ID}`,
        slack.redirectUrl
      ).href
    : undefined;

const slackConnectProvider = (
  slack: SlackOAuthConfig,
  run: RunHttp
): GenericOAuthConfig => ({
  providerId: SLACK_CONNECT_PROVIDER_ID,
  clientId: slack.clientId,
  clientSecret: Redacted.value(slack.clientSecret),
  authorizationUrl: slack.authorizationUrl,
  tokenUrl: slack.tokenUrl,
  scopes: [...CONNECT_BOT_SCOPES],
  pkce: true,
  disableSignUp: true,
  ...(connectRedirectUrl(slack)
    ? { redirectURI: connectRedirectUrl(slack) }
    : {}),
  getToken: ({ code, redirectURI, codeVerifier }) =>
    run(
      exchangeBotCode({
        clientId: slack.clientId,
        clientSecret: Redacted.value(slack.clientSecret),
        code,
        redirectUri: connectRedirectUrl(slack) ?? redirectURI,
        codeVerifier,
        tokenUrl: slack.tokenUrl,
      }).pipe(
        Effect.flatMap((access) =>
          Effect.map(Clock.currentTimeMillis, (now) => ({
            accessToken: access.access_token,
            tokenType: access.token_type,
            ...(access.refresh_token
              ? { refreshToken: access.refresh_token }
              : {}),
            ...(access.expires_in
              ? {
                  accessTokenExpiresAt: new Date(
                    now + access.expires_in * 1000
                  ),
                }
              : {}),
            scopes: scopeList(access.scope),
            idToken: JSON.stringify({
              teamId: access.team.id,
              installerId: access.authed_user.id,
            }),
          }))
        )
      )
    ),
  getUserInfo: (tokens) =>
    tokens.accessToken === undefined || tokens.idToken === undefined
      ? Promise.resolve(null)
      : run(
          Schema.decodeUnknown(Schema.parseJson(BotIdentity))(
            tokens.idToken
          ).pipe(
            Effect.flatMap((identity) =>
              identifyBot(slack.apiUrl, tokens.accessToken ?? "", identity)
            )
          )
        ),
  mapProfileToUser: () => ({}),
});

export const CHAT_PROVIDER_IDS: ReadonlySet<string> = new Set([
  SLACK_PROVIDER_ID,
  SLACK_CONNECT_PROVIDER_ID,
]);

export const chatProviders = (
  config: AuthConfigShape,
  runPromise: RunPromise
) =>
  config.slack
    ? [
        slackProvider(config.slack, withFetch(runPromise)),
        slackConnectProvider(config.slack, withFetch(runPromise)),
      ]
    : [];

export const connectableChatProviders = (
  config: AuthConfigShape
): readonly ChatProviderId[] => (config.slack ? [SLACK_PROVIDER_ID] : []);

export const chatLinkOrigins = (
  config: AuthConfigShape
): Readonly<Record<string, string>> =>
  config.slack?.redirectUrl
    ? {
        [SLACK_PROVIDER_ID]: new URL(config.slack.redirectUrl).origin,
        [SLACK_CONNECT_PROVIDER_ID]: new URL(config.slack.redirectUrl).origin,
      }
    : {};
