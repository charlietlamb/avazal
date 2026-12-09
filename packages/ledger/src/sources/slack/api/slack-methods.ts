import { parseSlackLink } from "@avazal/search/text/slack";
import { Effect, Option, type Redacted, Schema } from "effect";
import type { Holder } from "../store/slack-connections";
import { PersonalWriteRefused, SlackApi, type SlackParams } from "./slack-api";

const nullable = <A, I>(schema: Schema.Schema<A, I>) =>
  Schema.optionalWith(schema, { nullable: true });

const flag = Schema.optionalWith(Schema.Boolean, { default: () => false });

const OAuthAccess = Schema.Struct({
  app_id: Schema.String,
  access_token: nullable(Schema.String),
  scope: nullable(Schema.String),
  bot_user_id: nullable(Schema.String),
  authed_user: Schema.Struct({
    id: Schema.String,
    scope: nullable(Schema.String),
    access_token: nullable(Schema.String),
  }),
  team: nullable(
    Schema.Struct({ id: Schema.String, name: nullable(Schema.String) })
  ),
  enterprise: nullable(
    Schema.Struct({ id: Schema.String, name: nullable(Schema.String) })
  ),
  is_enterprise_install: flag,
});
export type SlackGrant = typeof OAuthAccess.Type;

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

const Topic = nullable(Schema.Struct({ value: Schema.String }));

const Channel = Schema.Struct({
  id: Schema.String,
  name: Schema.optionalWith(Schema.String, { default: () => "" }),
  is_private: flag,
  is_archived: flag,
  is_shared: flag,
  is_ext_shared: flag,
  is_pending_ext_shared: flag,
  is_org_shared: flag,
  is_member: flag,
  num_members: nullable(Schema.Number),
  context_team_id: nullable(Schema.String),
  topic: Topic,
});
export type SlackChannel = typeof Channel.Type;

export const isExternal = (channel: SlackChannel) =>
  channel.is_ext_shared ||
  channel.is_pending_ext_shared ||
  (channel.is_shared && !channel.is_org_shared);

export const isRestricted = (channel: SlackChannel) =>
  channel.is_private || isExternal(channel);

const Cursor = Schema.optionalWith(
  Schema.Struct({ next_cursor: nullable(Schema.String) }),
  { default: () => ({ next_cursor: undefined }) }
);

const withToken = <A, I>(
  method: string,
  sourceId: string,
  token: Redacted.Redacted,
  response: Schema.Schema<A, I>,
  options: { readonly params?: SlackParams; readonly json?: unknown } = {}
) =>
  Effect.flatMap(SlackApi, (api) =>
    api.call({
      method,
      auth: { _tag: "user", token },
      response,
      sourceId,
      ...options,
    })
  );

const botWrite = <A, E>(
  method: string,
  holder: Holder,
  call: Effect.Effect<A, E, SlackApi>
): Effect.Effect<A, E | PersonalWriteRefused, SlackApi> =>
  holder.bot ? call : Effect.fail(new PersonalWriteRefused({ method }));

export const chatPostMessage = (
  sourceId: string,
  holder: Holder,
  message: {
    readonly channel: string;
    readonly text: string;
    readonly parse?: "none" | undefined;
    readonly thread_ts?: string | undefined;
    readonly unfurl_links?: boolean | undefined;
  }
) =>
  botWrite(
    "chat.postMessage",
    holder,
    withToken(
      "chat.postMessage",
      sourceId,
      holder.token,
      Schema.Struct({ channel: Schema.String, ts: Schema.String }),
      {
        params: {
          ...message,
          unfurl_links: message.unfurl_links ?? false,
          ...(message.parse === undefined ? {} : { unfurl_media: false }),
        },
      }
    )
  );

export const chatPostEphemeral = (
  sourceId: string,
  holder: Holder,
  message: {
    readonly channel: string;
    readonly text: string;
    readonly user: string;
    readonly thread_ts?: string | undefined;
  }
) =>
  botWrite(
    "chat.postEphemeral",
    holder,
    withToken("chat.postEphemeral", sourceId, holder.token, Schema.Struct({}), {
      params: message,
    })
  );

export const conversationsOpen = (
  sourceId: string,
  holder: Holder,
  user: string
) =>
  botWrite(
    "conversations.open",
    holder,
    withToken(
      "conversations.open",
      sourceId,
      holder.token,
      Schema.Struct({ channel: Schema.Struct({ id: Schema.String }) }),
      { params: { users: user } }
    ).pipe(Effect.map((reply) => reply.channel.id))
  );

export const usersLookupByEmail = (
  sourceId: string,
  token: Redacted.Redacted,
  email: string
) =>
  withToken(
    "users.lookupByEmail",
    sourceId,
    token,
    Schema.Struct({ user: Schema.Struct({ id: Schema.String }) }),
    { params: { email } }
  ).pipe(Effect.map((reply) => reply.user.id));

export const conversationsInfo = (
  sourceId: string,
  token: Redacted.Redacted,
  channel: string
) =>
  withToken(
    "conversations.info",
    sourceId,
    token,
    Schema.Struct({ channel: Channel }),
    { params: { channel } }
  ).pipe(Effect.map((reply) => reply.channel));

export const chatGetPermalink = (
  sourceId: string,
  token: Redacted.Redacted,
  channel: string,
  messageTs: string
) =>
  withToken(
    "chat.getPermalink",
    sourceId,
    token,
    Schema.Struct({ permalink: Schema.String }),
    { params: { channel, message_ts: messageTs } }
  ).pipe(
    Effect.map(({ permalink }) =>
      Option.liftPredicate(
        permalink,
        (url) => parseSlackLink(url)?.domain != null
      )
    )
  );

const channelPage =
  (method: string, types: string) =>
  (sourceId: string, token: Redacted.Redacted, cursor: string | undefined) =>
    withToken(
      method,
      sourceId,
      token,
      Schema.Struct({
        channels: Schema.Array(Channel),
        response_metadata: Cursor,
      }),
      {
        params: {
          types,
          exclude_archived: true,
          limit: 200,
          ...(cursor === undefined ? {} : { cursor }),
        },
      }
    ).pipe(
      Effect.map((reply) => ({
        channels: reply.channels,
        nextCursor: reply.response_metadata.next_cursor || undefined,
      }))
    );

export const usersConversations = channelPage(
  "users.conversations",
  "public_channel,private_channel"
);

export const conversationsList = channelPage(
  "conversations.list",
  "public_channel"
);

export const publicConversations = channelPage(
  "users.conversations",
  "public_channel"
);

export const everyChannel =
  (page: typeof usersConversations) =>
  (sourceId: string, token: Redacted.Redacted) =>
    Effect.iterate(
      {
        cursor: undefined as string | undefined,
        seen: [] as readonly SlackChannel[],
        done: false,
      },
      {
        while: (state) => !state.done,
        body: (state) =>
          Effect.map(page(sourceId, token, state.cursor), (next) => ({
            cursor: next.nextCursor,
            done: next.nextCursor === undefined,
            seen: [...state.seen, ...next.channels],
          })),
      }
    ).pipe(Effect.map((state) => state.seen));

export const conversationsJoin = (
  sourceId: string,
  holder: Holder,
  channel: string
) =>
  botWrite(
    "conversations.join",
    holder,
    withToken("conversations.join", sourceId, holder.token, Schema.Struct({}), {
      params: { channel },
    })
  );

const Page = Schema.Struct({
  messages: Schema.Array(Schema.Unknown),
  response_metadata: Cursor,
});

const pageOf = (reply: typeof Page.Type) => ({
  messages: reply.messages,
  nextCursor: reply.response_metadata.next_cursor || undefined,
});

export interface PageRequest {
  readonly channel: string;
  readonly cursor: string | undefined;
  readonly limit: number;
}

export const conversationsHistory = (
  sourceId: string,
  token: Redacted.Redacted,
  request: PageRequest & { readonly oldest: string }
) =>
  withToken("conversations.history", sourceId, token, Page, {
    params: {
      channel: request.channel,
      oldest: request.oldest,
      limit: request.limit,
      ...(request.cursor === undefined ? {} : { cursor: request.cursor }),
    },
  }).pipe(Effect.map(pageOf));

export const conversationsReplies = (
  sourceId: string,
  token: Redacted.Redacted,
  request: PageRequest & { readonly ts: string }
) =>
  withToken("conversations.replies", sourceId, token, Page, {
    params: {
      channel: request.channel,
      ts: request.ts,
      limit: request.limit,
      ...(request.cursor === undefined ? {} : { cursor: request.cursor }),
    },
  }).pipe(Effect.map(pageOf));

const SlackUser = Schema.Struct({
  user: Schema.Struct({
    name: nullable(Schema.String),
    real_name: nullable(Schema.String),
    is_email_confirmed: flag,
    is_bot: flag,
    is_app_user: flag,
    team_id: nullable(Schema.String),
    is_restricted: flag,
    is_ultra_restricted: flag,
    is_stranger: flag,
    tz: nullable(Schema.String),
    profile: Schema.Struct({
      email: nullable(Schema.String),
      display_name: nullable(Schema.String),
      real_name: nullable(Schema.String),
      image_72: nullable(Schema.String),
    }),
  }),
});

const firstOf = (...names: (string | undefined)[]) =>
  names.find((name) => name !== undefined && name.trim() !== "");

export const usersInfo = (
  sourceId: string,
  token: Redacted.Redacted,
  user: string
) =>
  withToken("users.info", sourceId, token, SlackUser, {
    params: { user },
  }).pipe(
    Effect.map(({ user: found }) => ({
      name: firstOf(
        found.profile.display_name,
        found.profile.real_name,
        found.real_name,
        found.name
      ),
      realName: firstOf(found.profile.real_name, found.real_name),
      image: found.profile.image_72,
      email: found.is_email_confirmed ? found.profile.email : undefined,
      bot: found.is_bot || found.is_app_user || user === "USLACKBOT",
      homeTeam: found.team_id,
      timeZone: found.tz,
      guest:
        found.is_restricted || found.is_ultra_restricted || found.is_stranger,
    }))
  );
