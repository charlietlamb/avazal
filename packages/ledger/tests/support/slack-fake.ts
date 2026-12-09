import { slackConversationUrl } from "@avazal/search/text/slack";
import { HttpClient, HttpClientResponse } from "@effect/platform";
import { Clock, Effect, Layer } from "effect";

export const APP_BOT_USER = "UAPPBOT";

const WRITE_METHODS: ReadonlySet<string> = new Set([
  "conversations.join",
  "conversations.invite",
  "chat.postMessage",
  "chat.postEphemeral",
  "chat.meMessage",
]);

export interface FakeChannel {
  readonly id: string;
  readonly isArchived?: boolean;
  readonly isExtShared?: boolean;
  readonly isPrivate: boolean;
  readonly members: string[];
  readonly messages?: object[];
  readonly name: string;
  readonly topic: string;
}

interface FakeGrant {
  readonly appId: string;
  readonly bot?: string;
  readonly enterpriseId?: string;
  readonly isEnterpriseInstall?: boolean;
  readonly teamId?: string;
  readonly teamName?: string;
  readonly token: string;
  readonly userId: string;
}

export interface Reply {
  readonly body: object;
  readonly headers?: Record<string, string>;
  readonly status?: number;
}

export interface Call {
  readonly at: number;
  readonly json: unknown;
  readonly method: string;
  readonly params: URLSearchParams;
  readonly token: string | undefined;
}

export interface FakeSlack {
  readonly bots: Set<string>;
  readonly calls: Call[];
  readonly channels: Map<string, FakeChannel>;
  readonly emails: Map<string, string>;
  readonly grants: Map<string, FakeGrant>;
  readonly handlers: Map<string, (call: Call) => Reply | Effect.Effect<Reply>>;
  readonly tokens: Map<string, string>;
}

const decoder = new TextDecoder();

export const makeFakeSlack = (): FakeSlack => ({
  bots: new Set(),
  calls: [],
  channels: new Map(),
  emails: new Map(),
  grants: new Map(),
  handlers: new Map(),
  tokens: new Map(),
});

export const writesOf = (fake: FakeSlack) =>
  fake.calls.filter((call) => WRITE_METHODS.has(call.method));

const bearer = (header: string | undefined) => header?.replace("Bearer ", "");

const channelOf = (channel: FakeChannel, user: string | undefined) => ({
  id: channel.id,
  name: channel.name,
  is_private: channel.isPrivate,
  is_archived: channel.isArchived ?? false,
  is_shared: channel.isExtShared ?? false,
  is_ext_shared: channel.isExtShared ?? false,
  is_member: user !== undefined && channel.members.includes(user),
  num_members: channel.members.length,
  topic: { value: channel.topic },
});

const join = (fake: FakeSlack, call: Call, user: string): Reply => {
  const channel = fake.channels.get(call.params.get("channel") ?? "");
  if (channel === undefined || channel.isPrivate) {
    return { body: { ok: false, error: "channel_not_found" } };
  }
  channel.members.push(user);
  channel.messages?.unshift({
    type: "message",
    subtype: "channel_join",
    user,
    ts: `${Math.floor(call.at / 1000)}.000001`,
  });
  return { body: { ok: true } };
};

const USER_SCOPE =
  "channels:read,channels:history,groups:read,groups:history,users:read,users:read.email";

const BOT_SCOPE =
  "channels:read,channels:history,channels:join,chat:write,users:read,users:read.email";

const failed = (error: string): Reply => ({ body: { ok: false, error } });

const grantedTo = (grant: FakeGrant) =>
  grant.bot === undefined
    ? {
        authed_user: {
          id: grant.userId,
          scope: USER_SCOPE,
          access_token: grant.token,
          token_type: "user",
        },
      }
    : {
        access_token: grant.token,
        scope: BOT_SCOPE,
        bot_user_id: grant.bot,
        token_type: "bot",
        authed_user: { id: grant.userId },
      };

const oauthAccess = (fake: FakeSlack, call: Call): Reply => {
  const grant = fake.grants.get(call.params.get("code") ?? "");
  if (grant === undefined) {
    return failed("invalid_code");
  }
  fake.tokens.set(grant.token, grant.bot ?? grant.userId);
  if (grant.bot !== undefined) {
    fake.bots.add(grant.bot);
  }
  return {
    body: {
      ok: true,
      app_id: grant.appId,
      ...grantedTo(grant),
      team:
        grant.teamId === undefined
          ? null
          : { id: grant.teamId, name: grant.teamName ?? null },
      enterprise:
        grant.enterpriseId === undefined ? null : { id: grant.enterpriseId },
      is_enterprise_install: grant.isEnterpriseInstall ?? false,
    },
  };
};

const listed = (
  fake: FakeSlack,
  user: string,
  shown: (channel: FakeChannel) => boolean
): Reply => ({
  body: {
    ok: true,
    channels: [...fake.channels.values()]
      .filter(shown)
      .map((channel) => channelOf(channel, user)),
    response_metadata: { next_cursor: "" },
  },
});

const channelReply = (
  method: string,
  channel: FakeChannel,
  user: string
): Reply => {
  if (method === "conversations.info") {
    return { body: { ok: true, channel: channelOf(channel, user) } };
  }
  if (method === "conversations.members") {
    return { body: { ok: true, members: [...channel.members] } };
  }
  return channel.members.includes(user)
    ? { body: { ok: true, messages: channel.messages ?? [] } }
    : failed("not_in_channel");
};

const CHANNEL_METHODS: ReadonlySet<string> = new Set([
  "conversations.info",
  "conversations.members",
  "conversations.history",
]);

export const fakePermalink = (channel: string, ts: string) =>
  slackConversationUrl("avazal-test", channel, ts);

export const postAsBot = (call: Call): Reply => ({
  body: {
    ok: true,
    channel: `D${call.params.get("channel")}`,
    ts: `${Math.floor(call.at / 1000)}.000100`,
  },
});

const lookupByEmail = (fake: FakeSlack, call: Call): Reply => {
  const id = fake.emails.get(call.params.get("email") ?? "");
  return id === undefined
    ? failed("users_not_found")
    : { body: { ok: true, user: { id } } };
};

const postTo = (fake: FakeSlack, call: Call, user: string): Reply => {
  const channel = fake.channels.get(call.params.get("channel") ?? "");
  if (channel?.isArchived === true) {
    return failed("is_archived");
  }
  return channel === undefined || channel.members.includes(user)
    ? postAsBot(call)
    : failed("not_in_channel");
};

const botCall = (
  fake: FakeSlack,
  call: Call,
  user: string
): Reply | undefined => {
  if (
    call.method !== "chat.postMessage" &&
    call.method !== "users.lookupByEmail"
  ) {
    return;
  }
  if (!fake.bots.has(user)) {
    return failed("not_allowed_token_type");
  }
  return call.method === "chat.postMessage"
    ? postTo(fake, call, user)
    : lookupByEmail(fake, call);
};

const userCall = (fake: FakeSlack, call: Call, user: string): Reply => {
  const asBot = botCall(fake, call, user);
  if (asBot !== undefined) {
    return asBot;
  }
  if (call.method === "conversations.join") {
    return join(fake, call, user);
  }
  if (call.method === "users.conversations") {
    return listed(fake, user, (channel) => channel.members.includes(user));
  }
  if (call.method === "conversations.list") {
    return listed(fake, user, (channel) => !channel.isPrivate);
  }
  if (call.method === "chat.getPermalink") {
    return {
      body: {
        ok: true,
        permalink: fakePermalink(
          call.params.get("channel") ?? "",
          call.params.get("message_ts") ?? ""
        ),
      },
    };
  }
  if (!CHANNEL_METHODS.has(call.method)) {
    return failed("unknown_method");
  }
  const channel = fake.channels.get(call.params.get("channel") ?? "");
  return channel !== undefined &&
    (!channel.isPrivate || channel.members.includes(user))
    ? channelReply(call.method, channel, user)
    : failed("channel_not_found");
};

const answer = (fake: FakeSlack, call: Call) => {
  const handler = fake.handlers.get(call.method);
  if (handler !== undefined) {
    return handler(call);
  }
  if (call.method === "oauth.v2.access") {
    return oauthAccess(fake, call);
  }
  const user =
    call.token === undefined ? undefined : fake.tokens.get(call.token);
  return user === undefined
    ? failed("invalid_auth")
    : userCall(fake, call, user);
};

const paramsOf = (body: unknown) => {
  const raw =
    typeof body === "object" && body !== null && "body" in body
      ? (body as { body: Uint8Array }).body
      : undefined;
  return raw === undefined ? "" : decoder.decode(raw);
};

export const FakeSlackHttp = (fake: FakeSlack) =>
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request) =>
      Effect.gen(function* () {
        const at = yield* Clock.currentTimeMillis;
        const method = new URL(request.url).pathname.replace("/api/", "");
        const text = paramsOf(request.body);
        const call: Call = {
          at,
          method,
          json: text.startsWith("{") ? JSON.parse(text) : undefined,
          token: bearer(request.headers.authorization),
          params:
            text.startsWith("{") || text === ""
              ? new URLSearchParams()
              : new URLSearchParams(text),
        };
        fake.calls.push(call);
        const result = answer(fake, call);
        const reply = Effect.isEffect(result) ? yield* result : result;
        return HttpClientResponse.fromWeb(
          request,
          new Response(JSON.stringify(reply.body), {
            status: reply.status ?? 200,
            headers: reply.headers,
          })
        );
      })
    )
  );
