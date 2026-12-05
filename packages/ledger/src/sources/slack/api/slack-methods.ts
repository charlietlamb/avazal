import { Effect, type Redacted, Schema } from "effect";
import { SlackApi } from "./slack-api";

const OAuthAccess = Schema.Struct({
  access_token: Schema.String,
  scope: Schema.String,
  bot_user_id: Schema.String,
  app_id: Schema.String,
  team: Schema.optionalWith(Schema.Struct({ id: Schema.String }), {
    nullable: true,
  }),
  enterprise: Schema.optionalWith(Schema.Struct({ id: Schema.String }), {
    nullable: true,
  }),
  is_enterprise_install: Schema.optionalWith(Schema.Boolean, {
    default: () => false,
  }),
});

export const oauthAccess = (grant: {
  readonly clientId: string;
  readonly clientSecret: Redacted.Redacted;
  readonly code: string;
  readonly redirectUri: string;
}) =>
  Effect.flatMap(SlackApi, (api) =>
    api.call({
      method: "oauth.v2.access",
      auth: { _tag: "client", id: grant.clientId, secret: grant.clientSecret },
      params: { code: grant.code, redirect_uri: grant.redirectUri },
      response: OAuthAccess,
      sourceId: undefined,
    })
  );

const Topic = Schema.optionalWith(Schema.Struct({ value: Schema.String }), {
  nullable: true,
});

const flag = Schema.optionalWith(Schema.Boolean, { default: () => false });

const ConversationInfo = Schema.Struct({
  channel: Schema.Struct({
    id: Schema.String,
    name: Schema.optionalWith(Schema.String, { default: () => "" }),
    is_private: flag,
    is_archived: flag,
    is_shared: flag,
    is_ext_shared: flag,
    is_org_shared: flag,
    topic: Topic,
  }),
});

export const conversationsInfo = (
  sourceId: string,
  token: Redacted.Redacted,
  channel: string
) =>
  Effect.flatMap(SlackApi, (api) =>
    api.call({
      method: "conversations.info",
      auth: { _tag: "bot", token },
      params: { channel },
      response: ConversationInfo,
      sourceId,
    })
  ).pipe(Effect.map((reply) => reply.channel));
