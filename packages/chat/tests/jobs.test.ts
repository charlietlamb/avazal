import { expect, test } from "bun:test";
import {
  ChatAccountId,
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { Effect, Schema } from "effect";
import { ChatJob, chatGroupOf, encodeChatJob } from "../src/domain/jobs";

const decodeChatJob = Schema.decodeUnknown(Schema.parseJson(ChatJob));

const workspaceId = ChatWorkspaceId.make("chws_autumn");
const accountId = ChatAccountId.make("chac_charlie");

test.each([
  {},
  { queuedAt: 1000 },
])("ingest survives JSON encoding with or without a queue timestamp (%j)", (timing) => {
  const job: ChatJob = {
    _tag: "ChatIngest",
    workspaceId,
    provider: "slack",
    deliveryId: "Ev0PARITY",
    sealedPayload: "c2VhbGVk",
    ...timing,
  };
  expect(Effect.runSync(decodeChatJob(encodeChatJob(job)))).toEqual(job);
});

test("jobs group per workspace so one workspace never applies concurrently", () => {
  expect(
    chatGroupOf({
      _tag: "ChatIngest",
      workspaceId,
      provider: "slack",
      deliveryId: "Ev0",
      sealedPayload: "",
    })
  ).toBe("chat:chws_autumn");
  expect(
    chatGroupOf({ _tag: "ChatWorkspaceSync", workspaceId, accountId })
  ).toBe("chat:chws_autumn:sync");
  expect(chatGroupOf({ _tag: "ChatBackfill", workspaceId })).toBe(
    "chat:chws_autumn:search"
  );
  expect(chatGroupOf({ _tag: "ChatHistoryStep", workspaceId })).toBe(
    "chat:chws_autumn:history"
  );
  expect(
    chatGroupOf({
      _tag: "ChatFetchReplies",
      workspaceId,
      conversationId: ExternalId.make("C0GENERAL"),
      rootId: ExternalId.make("1700000000.000100"),
    })
  ).toBe("chat:chws_autumn:replies");
  expect(
    chatGroupOf({
      _tag: "ChatReconcile",
      workspaceId,
      conversationId: ConversationId.make("chcv_parity"),
    })
  ).toBe("chat:chws_autumn:history");
  expect(chatGroupOf({ _tag: "ChatPollPresence", workspaceId })).toBe(
    "chat:chws_autumn:presence"
  );
  expect(
    chatGroupOf({ _tag: "ChatRefreshReads", accountId, conversationIds: [] })
  ).toBe("chat:chac_charlie");
  expect(
    chatGroupOf({
      _tag: "ChatDelete",
      target: { _tag: "Account", accountId },
    })
  ).toBe("chat:chac_charlie");
  expect(chatGroupOf({ _tag: "ChatSweep" })).toBe("chat:schedules");
  expect(chatGroupOf({ _tag: "ChatSyncRosters", workspaceId })).toBe(
    "chat:chws_autumn:members"
  );
  expect(
    chatGroupOf({ _tag: "ChatResolveMembers", workspaceId, memberIds: [] })
  ).toBe("chat:chws_autumn:resolve");
});

test("a follow-up job stored before roster refreshes still decodes", () => {
  const stored = JSON.stringify({
    _tag: "ChatFollowUps",
    workspaceId,
    followUps: [
      { _tag: "FetchConversation", conversationId: "C0PARITY" },
      { _tag: "FetchReplies", conversationId: "C0PARITY", rootId: "1.2" },
    ],
  });
  expect(Effect.runSync(decodeChatJob(stored))).toEqual({
    _tag: "ChatFollowUps",
    workspaceId,
    followUps: [
      {
        _tag: "FetchConversation",
        conversationId: ExternalId.make("C0PARITY"),
      },
      {
        _tag: "FetchReplies",
        conversationId: ExternalId.make("C0PARITY"),
        rootId: ExternalId.make("1.2"),
      },
    ],
  });
});

test("a roster refresh follow-up survives the queue", () => {
  const job: ChatJob = {
    _tag: "ChatFollowUps",
    workspaceId,
    followUps: [
      {
        _tag: "FetchConversation",
        conversationId: ExternalId.make("C0SHARED"),
      },
      { _tag: "FetchRoster", conversationId: ExternalId.make("C0SHARED") },
    ],
  };
  expect(Effect.runSync(decodeChatJob(encodeChatJob(job)))).toEqual(job);
});

test("continuation jobs carry their cursor through the queue", () => {
  const jobs: ChatJob[] = [
    {
      _tag: "ChatWorkspaceSync",
      workspaceId,
      accountId,
      membersCursor: "dXNlcjpVMDY=",
    },
    { _tag: "ChatSyncRosters", workspaceId, offset: 200 },
    { _tag: "ChatSyncRosters", workspaceId, after: ExternalId.make("C0200") },
  ];
  for (const job of jobs) {
    expect(Effect.runSync(decodeChatJob(encodeChatJob(job)))).toEqual(job);
  }
});
