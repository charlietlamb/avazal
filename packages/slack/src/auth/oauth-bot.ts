import { Effect, Schema } from "effect";
import { AuthTest } from "../schemas/auth-test";
import { UserInfo } from "../schemas/responses";
import {
  type CodeExchange,
  exchange,
  postOAuth,
  postOAuthResponse,
  SlackOAuthError,
} from "./oauth";

const BotAccess = Schema.Struct({
  access_token: Schema.String,
  token_type: Schema.Literal("bot"),
  refresh_token: Schema.optional(Schema.String),
  expires_in: Schema.optional(Schema.Number.pipe(Schema.positive())),
  scope: Schema.String,
  team: Schema.Struct({ id: Schema.String }),
  authed_user: Schema.Struct({ id: Schema.String }),
  is_enterprise_install: Schema.optional(Schema.Literal(false)),
});
export const BotIdentity = Schema.Struct({
  teamId: Schema.String,
  installerId: Schema.String,
});
const scopesOf = (header: string | undefined) =>
  (header ?? "")
    .split(",")
    .map((scope) => scope.trim())
    .filter((scope) => scope !== "");

export const inspectBot = (apiUrl: string, token: string) =>
  Effect.map(
    postOAuthResponse(`${apiUrl}/auth.test`, {}, AuthTest, token),
    ({ result, headers }) => ({
      botUserId: result.user_id,
      scopes: scopesOf(headers["x-oauth-scopes"]),
    })
  ).pipe(Effect.withSpan("SlackOAuth.inspectBot"));

export const exchangeBotCode = (input: CodeExchange) =>
  exchange(input, BotAccess);
export const identifyBot = (
  apiUrl: string,
  token: string,
  identity: typeof BotIdentity.Type
) =>
  Effect.gen(function* () {
    const who = yield* postOAuth(`${apiUrl}/auth.test`, {}, AuthTest, token);
    if (who.team_id !== identity.teamId || !who.bot_id) {
      return yield* new SlackOAuthError({
        reason: "Slack Connect installation identity does not match",
      });
    }
    const { user } = yield* postOAuth(
      `${apiUrl}/users.info`,
      { user: identity.installerId },
      UserInfo,
      token
    );
    if (
      user.id !== identity.installerId ||
      user.team_id !== identity.teamId ||
      !user.profile.email ||
      user.deleted ||
      user.is_bot
    ) {
      return yield* new SlackOAuthError({
        reason: "Slack Connect installer profile is unavailable",
      });
    }
    return {
      email: user.profile.email,
      emailVerified: false,
      id: `${identity.teamId}:${identity.installerId}`,
      name:
        user.profile.real_name ||
        user.real_name ||
        user.name ||
        user.profile.email,
    };
  });
