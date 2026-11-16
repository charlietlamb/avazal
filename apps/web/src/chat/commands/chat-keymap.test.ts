import { describe, expect, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { commandTarget } from "@/chat/commands/chat-keymap";
import {
  EMPTY_MESSAGE_UI,
  type MessageTarget,
} from "@/chat/messages/message-ui-store";

const target = (id: string): MessageTarget => ({
  place: "stream",
  message: {
    conversationId: ConversationId.make("chcv_design"),
    id: ExternalId.make(id),
    sentAt: new Date("2026-10-25T11:05:00Z"),
    author: { _tag: "Unknown" },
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
  },
});

describe("commandTarget", () => {
  const newest = target("newest");
  const hovered = target("hovered");

  test.each([
    "react",
    "forward",
    "save",
    "agent",
  ] as const)("runs %s only on a message the pointer is on", (command) => {
    expect(commandTarget(command, EMPTY_MESSAGE_UI, newest)).toBe(null);
    expect(
      commandTarget(command, { ...EMPTY_MESSAGE_UI, hovered }, newest)
    ).toBe(hovered);
  });

  test("opens the newest thread when nothing is hovered", () => {
    expect(commandTarget("thread", EMPTY_MESSAGE_UI, newest)).toBe(newest);
    expect(
      commandTarget("thread", { ...EMPTY_MESSAGE_UI, hovered }, newest)
    ).toBe(hovered);
  });
});
