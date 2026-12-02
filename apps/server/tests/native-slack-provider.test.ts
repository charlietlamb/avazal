import { expect, test } from "bun:test";
import { Connections } from "@avazal/auth/connections/connections";
import { OutcomeUnknown } from "@avazal/chat/domain/errors";
import { ChatBotGrants } from "@avazal/chat/repositories/accounts/chat-bot-grants";
import { ChatPreferencesStore } from "@avazal/chat/repositories/chat-preferences";
import { ChatTokens } from "@avazal/chat-sync/services/connections/chat-tokens";
import { Database } from "@avazal/db/client";
import { schema } from "@avazal/db/schema";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { SlackNativeInput } from "@avazal/schema/ambient/triggers/native-slack";
import {
  ChatAccountId,
  ChatWorkspaceId,
  ConversationId,
  SlackChannelId,
  SlackMemberId,
  SlackMessageId,
  SlackThreadRootId,
} from "@avazal/schema/chat/ids";
import { DEFAULT_CHAT_PREFERENCES } from "@avazal/schema/chat/messages/saved";
import { Member } from "@avazal/schema/principal";
import { RateLimited } from "@avazal/schema/providers/errors";
import {
  SlackApiError,
  SlackWire,
  type SlackWireShape,
  type WireError,
} from "@avazal/slack/transport/wire";
import { drizzle } from "drizzle-orm/node-postgres";
import { Duration, Effect, Layer, Option, Redacted, Schema } from "effect";
import { makeNativeSlackProvider } from "../src/agents/native-slack-provider";

const owner = Schema.decodeUnknownSync(Member)({
  _tag: "Member",
  organizationId: "org-native",
  userId: "owner-native",
  memberId: "member-native",
  role: "member",
});
const approved = {
  accountId: ChatAccountId.make("chac_approved"),
  workspaceId: ChatWorkspaceId.make("chws_approved"),
  memberId: SlackMemberId.make("UAPPROVED"),
};
const conversationId = ConversationId.make("chcv_approved");
const otherConversation = ConversationId.make("chcv_other");
const runId = AgentRunId.make("arun_trigger");
const input: SlackNativeInput = {
  destination: approved,
  recipe: "forward",
  ruleRevision: 1,
  templateVersion: 1,
  prompt: "",
  readScope: [conversationId, otherConversation],
  event: {
    _tag: "SlackMessage",
    occurredAt: new Date(1200),
    conversationId,
    messageId: SlackMessageId.make("1.200000"),
    threadRootId: SlackThreadRootId.make("1.100000"),
  },
};

const fixture = () => {
  const state = {
    active: true,
    joined: true,
    remoteMember: "UAPPROVED",
    remoteJoined: true,
    revokeOnOpen: false,
    dm: true,
    botTeam: "TAPPROVED",
    postError: undefined as WireError | undefined,
    postedChannel: "DAPPROVED",
  };
  const reads: string[] = [];
  const tokens: string[] = [];
  const calls: {
    method: string;
    params: Parameters<SlackWireShape["call"]>[1];
  }[] = [];
  const db = drizzle.mock({ schema });
  Object.assign(db.$client, {
    query: ({ text }: { text: string }, params: unknown[]) => {
      reads.push(text);
      if (text.includes('from "chat_accounts"')) {
        const pinned =
          state.active &&
          [
            approved.accountId,
            approved.workspaceId,
            approved.memberId,
            owner.memberId,
          ].every((id) => params.includes(id));
        return Promise.resolve({ rows: pinned ? [["TAPPROVED"]] : [] });
      }
      const joined =
        state.joined &&
        params.includes(conversationId) &&
        params.includes(approved.accountId);
      return Promise.resolve({
        rows: joined ? [[conversationId, "CAPPROVED"]] : [],
      });
    },
  });
  const respond = (method: string, bot: boolean) => {
    switch (method) {
      case "auth.test":
        return bot
          ? { team_id: state.botTeam, user_id: "UBOT", bot_id: "BBOT" }
          : { team_id: "TAPPROVED", user_id: state.remoteMember };
      case "conversations.info":
        return { channel: { id: "CAPPROVED", is_member: state.remoteJoined } };
      case "conversations.open":
        if (state.revokeOnOpen) {
          state.active = false;
        }
        return { channel: { id: "DAPPROVED", user: approved.memberId } };
      case "chat.postMessage":
        return { channel: state.postedChannel, ts: "3.000001" };
      default:
        return {
          messages: [
            { ts: "1.200000", thread_ts: "1.100000", text: "Exact reply" },
            { ts: "1.300000", thread_ts: "1.100000", text: "Unapproved reply" },
            { ts: "1.100000", text: "Root" },
            { ts: "2.000000", text: "Outside window" },
            { ts: "1.000000", text: "Start of window" },
            { ts: "1.400000", text: "Hidden", hidden: true },
          ],
        };
    }
  };
  const call: SlackWireShape["call"] = (method, params, response, who) =>
    Effect.suspend(() => {
      calls.push({ method, params });
      return method === "chat.postMessage" && state.postError !== undefined
        ? Effect.fail(state.postError)
        : Schema.decodeUnknown(response)(
            respond(method, Redacted.value(who.token) === "workspace-bot")
          ).pipe(Effect.orDie);
    });

  const layer = Layer.mergeAll(
    Layer.succeed(Database, db),
    Layer.succeed(ChatTokens, {
      accessToken: (id) =>
        Effect.sync(() => {
          tokens.push(id);
          return Redacted.make("approved-user");
        }),
    }),
    Layer.mock(ChatBotGrants, {
      forWorkspace: (id) =>
        Effect.succeed(
          Option.some({
            authAccountId: id,
            botUserId: "UBOT",
            installerMemberId: "UINSTALLER",
            providerAccountId: id,
            providerId: "slack-connect",
            scopes: [],
            userId: owner.userId,
          })
        ),
    }),
    Layer.mock(Connections, {
      accessToken: () => Effect.succeed(Redacted.make("workspace-bot")),
    }),
    Layer.mock(ChatPreferencesStore, {
      get: () =>
        Effect.sync(() => ({
          ...DEFAULT_CHAT_PREFERENCES,
          notices: {
            ...DEFAULT_CHAT_PREFERENCES.notices,
            agent: {
              ...DEFAULT_CHAT_PREFERENCES.notices.agent,
              slackDm: state.dm,
            },
          },
        })),
    }),
    Layer.succeed(SlackWire, { call })
  );

  return {
    state,
    reads,
    tokens,
    calls,
    provider: () =>
      Effect.runPromise(Effect.provide(makeNativeSlackProvider, layer)),
  };
};

test("pins the exact owner/account/workspace/member and never falls back", async () => {
  const f = fixture();
  const provider = await f.provider();
  expect(await Effect.runPromise(provider.destination(owner, approved))).toBe(
    "approved"
  );
  expect(f.tokens).toEqual([approved.accountId]);
  expect(f.reads[0]).toContain('"chat_accounts"."status" = \'active\'');
  f.state.remoteMember = "UOTHER";
  expect(await Effect.runPromise(provider.destination(owner, approved))).toBe(
    "changed"
  );
  f.state.active = false;
  const prior = f.tokens.length;
  expect(
    (await Effect.runPromise(provider.send(owner, approved, runId, "message")))
      ._tag
  ).toBe("Rejected");
  expect(f.tokens).toHaveLength(prior);
  expect(f.calls.map(({ method }) => method)).toEqual([
    "auth.test",
    "auth.test",
  ]);
});

test("checks live membership and retrieves only the exact approved reply or digest window", async () => {
  const f = fixture();
  const provider = await f.provider();
  expect(
    await Effect.runPromise(
      provider.canRead(owner, { ...input, readScope: [otherConversation] })
    )
  ).toBe(false);
  expect(f.calls).toEqual([]);
  f.state.joined = false;
  expect(await Effect.runPromise(provider.canRead(owner, input))).toBe(false);
  f.state.joined = true;
  f.state.remoteJoined = false;
  expect(await Effect.runPromise(provider.canRead(owner, input))).toBe(false);
  f.state.remoteJoined = true;
  const evidence = await Effect.runPromise(provider.evidence(owner, input));
  expect(Option.getOrThrow(evidence).map(({ text }) => text)).toEqual([
    "Exact reply",
  ]);
  expect(f.calls.at(-1)).toEqual({
    method: "conversations.replies",
    params: {
      channel: "CAPPROVED",
      ts: "1.100000",
      oldest: "1.200000",
      latest: "1.200000",
      inclusive: true,
      limit: 2,
    },
  });
  const digest = await Effect.runPromise(
    provider.evidence(owner, {
      ...input,
      readScope: [conversationId],
      event: {
        _tag: "Preview",
        since: new Date(1000),
        occurredAt: new Date(2000),
      },
    })
  );
  expect(Option.getOrThrow(digest).map(({ text }) => text)).toEqual([
    "Unapproved reply",
    "Exact reply",
    "Root",
    "Start of window",
  ]);
  expect(f.calls.at(-1)?.params).toMatchObject({
    oldest: "1.000",
    latest: "1.999999",
    limit: 15,
  });
});

test("honors DM preferences, escapes Slack syntax, and reports throttled or ambiguous posts", async () => {
  const f = fixture();
  const provider = await f.provider();
  const send = () =>
    Effect.runPromise(
      provider.send(owner, approved, runId, "<!here> & <https://example.test>")
    );
  f.state.dm = false;
  expect(await Effect.runPromise(provider.destination(owner, approved))).toBe(
    "dm_off"
  );
  expect((await send())._tag).toBe("Rejected");
  f.state.dm = true;
  f.state.botTeam = "TOTHER";
  expect((await send())._tag).toBe("Rejected");
  expect(f.calls.some(({ method }) => method === "conversations.open")).toBe(
    false
  );
  f.state.botTeam = "TAPPROVED";
  f.state.revokeOnOpen = true;
  expect((await send())._tag).toBe("Rejected");
  expect(f.calls.some(({ method }) => method === "chat.postMessage")).toBe(
    false
  );
  f.state.revokeOnOpen = false;
  f.state.active = true;
  f.state.postError = new RateLimited({ retryAfter: Duration.seconds(7) });
  expect(await send()).toEqual({ _tag: "Throttled", retryAfterMs: 7000 });
  f.state.postError = new OutcomeUnknown({ reason: "timeout" });
  expect((await send())._tag).toBe("Uncertain");
  f.state.postError = new SlackApiError({
    method: "chat.postMessage",
    error: "missing_scope",
  });
  expect((await send())._tag).toBe("Rejected");
  f.state.postError = undefined;
  f.state.postedChannel = "DOTHER";
  expect((await send())._tag).toBe("Uncertain");
  f.state.postedChannel = "DAPPROVED";
  expect(await send()).toEqual({
    _tag: "Accepted",
    receipt: {
      channelId: SlackChannelId.make("DAPPROVED"),
      messageId: SlackMessageId.make("3.000001"),
    },
  });

  const posts = f.calls.filter(({ method }) => method === "chat.postMessage");
  expect(posts).toHaveLength(5);
  expect(new Set(posts.map(({ params }) => params.client_msg_id)).size).toBe(1);
  expect(posts[0]?.params).toMatchObject({
    channel: "DAPPROVED",
    text: "&lt;!here&gt; &amp; &lt;https://example.test&gt;",
    mrkdwn: false,
    parse: "none",
    link_names: false,
    unfurl_links: false,
    unfurl_media: false,
  });
  expect(
    f.calls.find(({ method }) => method === "conversations.open")?.params.users
  ).toBe(approved.memberId);
});
