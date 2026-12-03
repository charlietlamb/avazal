import { describe, expect, test } from "bun:test";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { Schema } from "effect";
import {
  dropNewLine,
  followsUp,
  keepLine,
  newLineKey,
  streamItems,
  withoutOpenDay,
} from "@/chat/messages/stream-items";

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

  test("finds the first unread message after an unloaded cursor in the same millisecond", () => {
    const at = "2027-01-15T08:00:00.123Z";
    const messages = [
      message("1800000000.123100", at, "U0MAYA"),
      message("1800000000.123300", at, "U0ME"),
      {
        ...message("1800000000.123400", at, "U0MAYA"),
        kind: "system" as const,
      },
      {
        ...message("1800000000.123500", at, "U0MAYA"),
        deletedAt: new Date(at),
      },
      message("1800000000.123600", at, "U0MAYA"),
    ];
    const items = streamItems(
      messages,
      {
        conversationId,
        messageId: ExternalId.make("1800000000.123200"),
        at: new Date(at),
      },
      me,
      new Date(at),
      "UTC"
    );
    expect(newLineKey(items)).toBe("1800000000.123600");
  });

  test("groups a follow-up from the same person within five minutes", () => {
    const items = streamItems(
      [
        message("1", "2026-10-25T09:00:00Z", "U0MAYA"),
        message("2", "2026-10-25T09:04:00Z", "U0MAYA"),
        message("3", "2026-10-25T09:05:00Z", "U0DAN"),
        message("4", "2026-10-25T09:20:00Z", "U0DAN"),
        {
          ...message("5", "2026-10-25T09:21:00Z", "U0DAN"),
          kind: "system",
          system: { _tag: "pinned", messageId: null },
        },
      ],
      null,
      me,
      new Date("2026-10-25T12:00:00Z"),
      "UTC"
    );
    expect(
      items.flatMap((item) =>
        item.kind === "message" ? [[item.key, item.grouped]] : []
      )
    ).toEqual([
      ["1", false],
      ["2", true],
      ["3", false],
      ["4", false],
      ["5", false],
    ]);
  });

  test("skips system rows with nothing to describe", () => {
    const blank: ChatMessage = {
      ...message("2", "2026-10-25T09:01:00Z", "U0MAYA"),
      kind: "system",
      system: { _tag: "unknown", subtype: "assistant_app_thread" },
    };
    const items = streamItems(
      [message("1", "2026-10-25T09:00:00Z", "U0MAYA"), blank],
      null,
      me,
      new Date("2026-10-25T12:00:00Z"),
      "UTC"
    );
    expect(
      items.flatMap((item) => (item.kind === "message" ? [item.key] : []))
    ).toEqual(["1"]);
  });

  test("follow-ups group thread replies from the same person", () => {
    const reply = (
      id: string,
      sentAt: string,
      author: string
    ): ChatMessage => ({
      ...message(id, sentAt, author),
      thread: {
        rootId: ExternalId.make("0"),
        replyCount: Schema.decodeSync(Schema.NonNegativeInt)(0),
        replyMemberIds: [],
        latestReplyAt: null,
        broadcast: false,
        locked: false,
        following: false,
        rootPreview: null,
        replyApps: [],
      },
    });
    const first = reply("1", "2026-10-25T09:00:00Z", "U0DOM");
    expect(followsUp(first, reply("2", "2026-10-25T09:01:00Z", "U0DOM"))).toBe(
      true
    );
    expect(followsUp(first, reply("3", "2026-10-25T09:01:00Z", "U0ME"))).toBe(
      false
    );
  });

  test("a message after one with thread replies starts a new group", () => {
    const root = message("1", "2026-10-25T09:00:00Z", "U0DOM");
    const next = message("2", "2026-10-25T09:02:00Z", "U0DOM");
    expect(followsUp(root, next)).toBe(true);
    expect(
      followsUp(
        {
          ...root,
          thread: {
            rootId: root.id,
            replyCount: Schema.decodeSync(Schema.NonNegativeInt)(2),
            replyMemberIds: [],
            latestReplyAt: new Date("2026-10-25T09:01:00Z"),
            broadcast: false,
            locked: false,
            following: false,
            rootPreview: null,
            replyApps: [],
          },
        },
        next
      )
    ).toBe(false);
  });

  test("dropping the new line regroups the message under it as if it had been read", () => {
    const messages = [
      message("1", "2026-10-25T09:00:00Z", "U0MAYA"),
      message("2", "2026-10-25T09:01:00Z", "U0MAYA"),
    ];
    const now = new Date("2026-10-25T12:00:00Z");
    const unread = streamItems(
      messages,
      { conversationId, messageId: ExternalId.make("1"), at: now },
      me,
      now,
      "UTC"
    );
    expect(dropNewLine(unread)).toEqual(
      streamItems(messages, null, me, now, "UTC")
    );
  });

  test("dropping the new line keeps a message after a day divider ungrouped", () => {
    const messages = [
      message("1", "2026-10-24T23:59:00Z", "U0MAYA"),
      message("2", "2026-10-25T00:01:00Z", "U0MAYA"),
    ];
    const now = new Date("2026-10-25T12:00:00Z");
    const unread = streamItems(
      messages,
      { conversationId, messageId: ExternalId.make("1"), at: now },
      me,
      now,
      "UTC"
    );
    expect(dropNewLine(unread)).toEqual(
      streamItems(messages, null, me, now, "UTC")
    );
  });
  test("the oldest day's divider waits until that day's first message has loaded", () => {
    const items = streamItems(
      [
        message("1", "2026-10-24T09:00:00Z", "U0MAYA"),
        message("2", "2026-10-25T09:00:00Z", "U0MAYA"),
      ],
      null,
      me,
      new Date("2026-10-25T12:00:00Z")
    );
    expect(withoutOpenDay(items, true).map((item) => item.kind)).toEqual([
      "message",
      "day",
      "message",
    ]);
    expect(withoutOpenDay(items, false)).toBe(items);
  });
});

describe("keepLine", () => {
  const messages = [
    message("1", "2026-10-25T09:00:00Z", "U0MAYA"),
    message("2", "2026-10-25T09:01:00Z", "U0MAYA"),
  ];
  const now = new Date("2026-10-25T12:00:00Z");
  const unread = streamItems(
    messages,
    {
      conversationId,
      messageId: ExternalId.make("1"),
      at: new Date("2026-10-25T09:00:00Z"),
    },
    me,
    now,
    "UTC"
  );
  const read = streamItems(messages, null, me, now, "UTC");

  test("puts a read line back where the New line was, with the message under it ungrouped", () => {
    const before = newLineKey(unread);
    expect(before).not.toBeNull();
    expect(keepLine(read, before ?? "", true)).toEqual(
      unread.map((item) =>
        item.kind === "new" ? { ...item, read: true } : item
      )
    );
  });

  test("moves a New line that advanced while reading back to where it was held", () => {
    const three = [...messages, message("3", "2026-10-25T09:02:00Z", "U0MAYA")];
    const readTo = (id: string, at: string) =>
      streamItems(
        three,
        { conversationId, messageId: ExternalId.make(id), at: new Date(at) },
        me,
        now,
        "UTC"
      );
    const opened = readTo("1", "2026-10-25T09:00:00Z");
    const partly = readTo("2", "2026-10-25T09:01:00Z");
    const held = newLineKey(opened);
    expect(newLineKey(partly)).not.toBe(held);
    expect(keepLine(partly, held ?? "", false)).toEqual(opened);
  });

  test("leaves the items alone when the held message is gone", () => {
    expect(keepLine(read, "missing", true)).toBe(read);
  });
});
