import { describe, expect, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { LaterItem, LaterPage } from "@avazal/schema/chat/messages/saved";
import { applyLater, findLater } from "@/chat/later/later-cache";

const design = ConversationId.make("chcv_design");
const SAVED_AT = new Date("2026-10-21T10:00:00Z");

const message = (id: string): ChatMessage => ({
  conversationId: design,
  id: ExternalId.make(id),
  sentAt: new Date("2026-10-21T09:00:00Z"),
  author: { _tag: "Member", memberId: ExternalId.make("U0MAYA") },
  kind: "message",
  system: null,
  content: {
    blocks: [{ _tag: "Section", inlines: [{ _tag: "Text", text: `m${id}` }] }],
  },
  attachments: [],
  thread: null,
  editedAt: null,
  restricted: null,
  files: [],
  reactions: [],
  pinned: false,
  deletedAt: null,
});

const item = (id: string, state: LaterItem["state"]): LaterItem => ({
  conversationId: design,
  messageId: ExternalId.make(id),
  state,
  source: "avazal",
  remindAt: null,
  savedAt: SAVED_AT,
  message: message(id),
});

const COUNTS = { in_progress: 2, archived: 0, completed: 1 };

const page = (...items: readonly LaterItem[]): LaterPage => ({
  items,
  counts: COUNTS,
  members: [],
});

const pages = () => ({
  in_progress: page(item("1", "in_progress"), item("2", "in_progress")),
  completed: page(item("3", "completed")),
});

const ids = (value: LaterPage | undefined): readonly string[] =>
  value?.items.map((entry) => entry.messageId) ?? [];

const key = (id: string) => ({
  conversationId: design,
  messageId: ExternalId.make(id),
});

describe("applyLater", () => {
  test("saving a new message puts it first in progress and counts it", () => {
    const next = applyLater(pages(), {
      kind: "save",
      message: message("9"),
      savedAt: SAVED_AT,
    });
    expect(ids(next.in_progress)).toEqual(["9", "1", "2"]);
    expect(next.in_progress?.counts).toEqual({
      in_progress: 3,
      archived: 0,
      completed: 1,
    });
    expect(next.completed?.counts.in_progress).toBe(3);
  });

  test("saving a message that is already saved changes nothing", () => {
    const next = applyLater(pages(), {
      kind: "save",
      message: message("3"),
      savedAt: SAVED_AT,
    });
    expect(ids(next.in_progress)).toEqual(["1", "2"]);
    expect(ids(next.completed)).toEqual(["3"]);
    expect(next.in_progress?.counts).toEqual(COUNTS);
  });

  test("completing moves the item to the top of Completed", () => {
    const next = applyLater(pages(), {
      kind: "set",
      key: key("2"),
      patch: { state: "completed" },
    });
    expect(ids(next.in_progress)).toEqual(["1"]);
    expect(ids(next.completed)).toEqual(["2", "3"]);
    expect(next.completed?.counts).toEqual({
      in_progress: 1,
      archived: 0,
      completed: 2,
    });
  });

  test("setting a reminder keeps the item in place", () => {
    const at = new Date("2026-10-21T16:00:00Z");
    const next = applyLater(pages(), {
      kind: "set",
      key: key("2"),
      patch: { remindAt: at },
    });
    expect(ids(next.in_progress)).toEqual(["1", "2"]);
    expect(findLater([next.in_progress], key("2"))?.remindAt).toEqual(at);
    expect(next.in_progress?.counts).toEqual(COUNTS);
  });

  test("removing drops the item and its count", () => {
    const next = applyLater(pages(), { kind: "remove", key: key("3") });
    expect(ids(next.completed)).toEqual([]);
    expect(next.in_progress?.counts).toEqual({
      in_progress: 2,
      archived: 0,
      completed: 0,
    });
  });

  test("the server's item replaces the optimistic one and keeps the message", () => {
    const saved = applyLater(pages(), {
      kind: "save",
      message: message("9"),
      savedAt: SAVED_AT,
    });
    const confirmed = applyLater(saved, {
      kind: "server",
      item: { ...item("9", "in_progress"), message: null },
    });
    expect(ids(confirmed.in_progress)).toEqual(["9", "1", "2"]);
    expect(findLater([confirmed.in_progress], key("9"))?.message?.id).toBe(
      ExternalId.make("9")
    );
    expect(confirmed.in_progress?.counts.in_progress).toBe(3);
  });

  test("an unknown item leaves every page untouched", () => {
    const next = applyLater(pages(), {
      kind: "set",
      key: key("404"),
      patch: { state: "archived" },
    });
    expect(next).toEqual(pages());
  });
});
