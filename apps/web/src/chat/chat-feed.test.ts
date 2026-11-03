import { describe, expect, test } from "bun:test";
import {
  ChatAccountId,
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { Option } from "effect";
import { parseHint, staleKeys } from "@/chat/chat-feed";

const workspaceId = ChatWorkspaceId.make("chws_a");
const conversationId = ConversationId.make("chcv_design");
const at = new Date("2026-10-25T10:00:00Z");

describe("chat feed", () => {
  test("parses a changed hint", () => {
    expect(parseHint('{"workspaceId":"chws_a","seq":7}')).toEqual(
      Option.some({ workspaceId: "chws_a", seq: 7 })
    );
    expect(Option.isNone(parseHint("resync"))).toBe(true);
  });

  test("maps events to the query keys they make stale, once each", () => {
    expect(
      staleKeys(workspaceId, [
        {
          seq: 1,
          conversationId,
          createdAt: at,
          event: {
            _tag: "message.upserted",
            conversationId,
            messageId: ExternalId.make("1.0"),
          },
        },
        {
          seq: 2,
          conversationId,
          createdAt: at,
          event: {
            _tag: "read.changed",
            conversationId,
            accountId: ChatAccountId.make("chac_a"),
          },
        },
      ])
    ).toEqual([
      ["chat", "chws_a", "messages", "chcv_design"],
      ["chat", "chws_a", "pins", "chcv_design"],
      ["chat", "chws_a", "sidebar"],
      ["chat", "chws_a", "activity"],
    ]);
  });
});
