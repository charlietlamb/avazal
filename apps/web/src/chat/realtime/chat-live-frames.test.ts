import { describe, expect, test } from "bun:test";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { Option } from "effect";
import {
  parseAgentStatusEvent,
  parseCanvasEvent,
  parseHint,
  parsePresenceEvent,
  parseTypingEvent,
} from "@/chat/data/chat-feed";

const CAPTURED = {
  changed: '{"workspaceId":"chws_mine","seq":4,"events":[],"arrived":[]}',
  typing:
    '{"workspaceId":"chws_mine","conversationId":"chcv_design","threadRootId":null,"memberId":"U0MAYA"}',
  threadTyping:
    '{"workspaceId":"chws_mine","conversationId":"chcv_design","threadRootId":"1700000000.000100","memberId":"U0MAYA"}',
  presence:
    '{"workspaceId":"chws_mine","presences":[{"memberId":"U0MAYA","state":"active","source":"avazal","inCall":false,"dndUntil":null,"checkedAt":"2026-10-25T12:00:00.000Z"}]}',
  agentStatus:
    '{"workspaceId":"chws_mine","conversationId":"chcv_design","threadRootId":"1700000000.000100","memberId":"UBOT","status":"is thinking...","loadingMessages":["Reading the thread"],"displayName":null,"session":false,"eventAt":1700000001000}',
  canvas: '{"workspaceId":"chws_mine","fileId":"F0SPEC","memberId":"U0MAYA"}',
  anonymousCanvas:
    '{"workspaceId":"chws_mine","fileId":"F0PLAN","memberId":null}',
};

const workspaceId = ChatWorkspaceId.make("chws_mine");
const conversationId = ConversationId.make("chcv_design");
const maya = ExternalId.make("U0MAYA");

describe("chat live frames captured from the server", () => {
  test("decode with the shared frame schemas", () => {
    expect(parseHint(CAPTURED.changed)).toEqual(
      Option.some({ workspaceId, seq: 4, events: [], arrived: [] })
    );
    expect(Option.getOrThrow(parseTypingEvent(CAPTURED.typing))).toEqual({
      workspaceId,
      conversationId,
      threadRootId: null,
      memberId: maya,
    });
    expect(
      Option.getOrThrow(parseTypingEvent(CAPTURED.threadTyping)).threadRootId
    ).toBe(ExternalId.make("1700000000.000100"));
    expect(
      Option.getOrThrow(parseAgentStatusEvent(CAPTURED.agentStatus))
    ).toEqual({
      workspaceId,
      conversationId,
      threadRootId: ExternalId.make("1700000000.000100"),
      memberId: ExternalId.make("UBOT"),
      status: "is thinking...",
      loadingMessages: ["Reading the thread"],
      displayName: null,
      session: false,
      eventAt: 1_700_000_001_000,
    });
    expect(Option.getOrThrow(parsePresenceEvent(CAPTURED.presence))).toEqual({
      workspaceId,
      presences: [
        {
          memberId: maya,
          state: "active",
          source: "avazal",
          inCall: false,
          dndUntil: null,
          checkedAt: new Date("2026-10-25T12:00:00.000Z"),
        },
      ],
    });
    expect([
      Option.getOrThrow(parseCanvasEvent(CAPTURED.canvas)),
      Option.getOrThrow(parseCanvasEvent(CAPTURED.anonymousCanvas)),
    ]).toEqual([
      { workspaceId, fileId: ExternalId.make("F0SPEC"), memberId: maya },
      { workspaceId, fileId: ExternalId.make("F0PLAN"), memberId: null },
    ]);
  });
});
