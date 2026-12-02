import { expect, test } from "bun:test";
import type { SlackNativeInput } from "@avazal/schema/ambient/triggers/native-slack";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import {
  ChatAccountId,
  ChatWorkspaceId,
  ConversationId,
  SlackMemberId,
  SlackMessageId,
  SlackThreadRootId,
} from "@avazal/schema/chat/ids";
import {
  Member,
  MemberId,
  OrganizationId,
  UserId,
} from "@avazal/schema/principal";
import { HttpClient } from "@effect/platform";
import { ConfigProvider, Effect } from "effect";
import { makeNativeSlackDecide } from "../src/agents/native-slack-claude";

const member = Member.make({
  organizationId: OrganizationId.make("org_test"),
  userId: UserId.make("user_test"),
  memberId: MemberId.make("member_test"),
  role: "member",
});

const conversationId = ConversationId.make("chcv_test");
const messageId = SlackMessageId.make("1796202000.000001");
const occurredAt = new Date("2026-12-02T09:00:00Z");
const input = {
  destination: {
    accountId: ChatAccountId.make("chac_test"),
    workspaceId: ChatWorkspaceId.make("chws_test"),
    memberId: SlackMemberId.make("UTEST"),
  },
  recipe: "summarize",
  prompt: "Tell me what shipped.",
  readScope: [conversationId],
  ruleRevision: 1,
  templateVersion: 1,
} as const satisfies Omit<SlackNativeInput, "event">;

const filteredMessage = {
  ...input,
  requestedModel: "claude-explicit-test",
  event: {
    _tag: "SlackMessage",
    occurredAt,
    conversationId,
    messageId,
    threadRootId: SlackThreadRootId.make(messageId),
  },
} as const satisfies SlackNativeInput;

const digest = {
  ...input,
  event: {
    _tag: "ScheduleWindow",
    occurredAt: new Date("2026-12-02T10:00:00Z"),
    since: new Date("2026-12-02T08:00:00Z"),
    ruleId: TriggerId.make("trg_test"),
  },
} as const satisfies SlackNativeInput;

test.each([
  filteredMessage,
  digest,
])("blocks model decisions without native billing authorization", async (run) => {
  const fakeProvider = HttpClient.make(() =>
    Effect.die("Unexpected provider request")
  );

  const result = await Effect.runPromise(
    Effect.gen(function* () {
      const decide = yield* makeNativeSlackDecide;
      return yield* decide(member, run, [
        {
          source: { conversationId, messageId },
          text: "We shipped saved views.",
          occurredAt,
        },
      ]);
    }).pipe(
      Effect.provideService(HttpClient.HttpClient, fakeProvider),
      Effect.withConfigProvider(
        ConfigProvider.fromMap(
          new Map([["ANTHROPIC_API_KEY", "sk-ant-hosted-test"]])
        )
      )
    )
  );

  expect(result).toEqual({
    _tag: "ExecutionBlocked",
    reason: "model_unavailable",
  });
});
