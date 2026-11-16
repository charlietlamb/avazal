import { describe, expect, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { stepMessage } from "@/chat/messages/message-step";
import type { StreamItem } from "@/chat/messages/stream-items";

const message = (id: string, patch: Partial<ChatMessage> = {}): StreamItem => ({
  kind: "message",
  grouped: false,
  key: id,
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
    ...patch,
  },
});

const items: readonly StreamItem[] = [
  { kind: "day", key: "day", label: "Today" },
  message("first"),
  message("gone", { deletedAt: new Date("2026-10-25T11:06:00Z") }),
  { kind: "new", key: "new", read: false },
  message("second"),
];

const idAt = (from: number, by: 1 | -1) =>
  stepMessage(items, from, by)?.message.id ?? null;

describe("stepMessage", () => {
  test("skips dividers and deleted messages both ways", () => {
    expect(idAt(1, 1)).toBe(ExternalId.make("second"));
    expect(idAt(4, -1)).toBe(ExternalId.make("first"));
  });

  test("stops at either end", () => {
    expect(idAt(4, 1)).toBeNull();
    expect(idAt(1, -1)).toBeNull();
  });

  test("starting past the end picks the newest message", () => {
    expect(stepMessage(items, items.length, -1)?.index).toBe(4);
  });
});
