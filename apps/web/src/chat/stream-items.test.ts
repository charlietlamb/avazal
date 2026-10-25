import { describe, expect, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat-ids";
import type { ChatMessage } from "@avazal/schema/chat-message";
import { streamItems } from "@/chat/stream-items";

const conversationId = ConversationId.make("chcv_design");
const me = ExternalId.make("U0ME");

const message = (id: string, sentAt: string, author: string): ChatMessage => ({
  conversationId,
  id: ExternalId.make(id),
  sentAt: new Date(sentAt),
  author: { _tag: "Member", memberId: ExternalId.make(author) },
  kind: "message",
  system: null,
  content: { blocks: [] },
  attachments: [],
  thread: null,
  editedAt: null,
  restricted: null,
  files: [],
  reactions: [],
  pinned: false,
  deletedAt: null,
});

describe("streamItems", () => {
  test("adds day dividers and the new line before the first unread from someone else", () => {
    const messages = [
      message("1", "2026-10-24T09:00:00Z", "U0MAYA"),
      message("2", "2026-10-25T09:00:00Z", "U0ME"),
      message("3", "2026-10-25T09:05:00Z", "U0MAYA"),
    ];
    const items = streamItems(
      messages,
      {
        conversationId,
        messageId: ExternalId.make("1"),
        at: new Date("2026-10-24T09:00:00Z"),
      },
      me,
      new Date("2026-10-25T12:00:00Z"),
      "UTC"
    );
    expect(
      items.map((item) => (item.kind === "day" ? item.label : item.key))
    ).toEqual(["Yesterday", "1", "Today", "2", "new", "3"]);
  });
});
