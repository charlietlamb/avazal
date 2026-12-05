import { HttpClient, HttpClientResponse } from "@effect/platform";
import { Clock, Effect, Layer } from "effect";

interface FakeChannel {
  readonly id: string;
  readonly isPrivate: boolean;
  readonly isShared: boolean;
  readonly name: string;
  readonly topic: string;
}

interface FakeGrant {
  readonly appId: string;
  readonly botUserId: string;
  readonly enterpriseId?: string;
  readonly isEnterpriseInstall?: boolean;
  readonly teamId?: string;
  readonly token: string;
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
  readonly calls: Call[];
  readonly channels: Map<string, FakeChannel>;
  readonly grants: Map<string, FakeGrant>;
  readonly handlers: Map<string, (call: Call) => Reply>;
}

const decoder = new TextDecoder();

export const makeFakeSlack = (): FakeSlack => ({
  calls: [],
  channels: new Map(),
  grants: new Map(),
  handlers: new Map(),
});

const bearer = (header: string | undefined) => header?.replace("Bearer ", "");

const answer = (fake: FakeSlack, call: Call): Reply => {
  const handler = fake.handlers.get(call.method);
  if (handler !== undefined) {
    return handler(call);
  }
  if (call.method === "oauth.v2.access") {
    const grant = fake.grants.get(call.params.get("code") ?? "");
    return grant === undefined
      ? { body: { ok: false, error: "invalid_code" } }
      : {
          body: {
            ok: true,
            access_token: grant.token,
            scope:
              "channels:read,channels:history,channels:join,chat:write,users:read,users:read.email",
            bot_user_id: grant.botUserId,
            app_id: grant.appId,
            authed_user: { id: "UADMIN" },
            team: grant.teamId === undefined ? null : { id: grant.teamId },
            enterprise:
              grant.enterpriseId === undefined
                ? null
                : { id: grant.enterpriseId },
            is_enterprise_install: grant.isEnterpriseInstall ?? false,
          },
        };
  }
  if (call.method === "conversations.info") {
    const channel = fake.channels.get(call.params.get("channel") ?? "");
    return channel === undefined
      ? { body: { ok: false, error: "channel_not_found" } }
      : {
          body: {
            ok: true,
            channel: {
              id: channel.id,
              name: channel.name,
              is_private: channel.isPrivate,
              is_shared: channel.isShared,
              topic: { value: channel.topic },
            },
          },
        };
  }
  if (
    [
      "conversations.join",
      "chat.postMessage",
      "views.publish",
      "views.open",
    ].includes(call.method)
  ) {
    return { body: { ok: true } };
  }
  if (call.method === "conversations.list") {
    return {
      body: {
        ok: true,
        channels: [...fake.channels.values()].map((channel) => ({
          id: channel.id,
          name: channel.name,
          is_private: channel.isPrivate,
          is_shared: channel.isShared,
          num_members: 3,
          topic: { value: channel.topic },
        })),
        response_metadata: { next_cursor: "" },
      },
    };
  }
  return { body: { ok: false, error: "unknown_method" } };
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
      Effect.map(Clock.currentTimeMillis, (at) => {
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
        const reply = answer(fake, call);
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
