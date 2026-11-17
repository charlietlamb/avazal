import { describe, expect, test } from "bun:test";
import {
  type ChatUnread,
  chatAttention,
  chatIndicator,
  countIndicator,
  unreadIndicator,
} from "@/tabs/bar/tab-indicator";

const row = (patch: Partial<ChatUnread>): ChatUnread => ({
  direct: false,
  mentions: 0,
  muted: false,
  unread: 0,
  ...patch,
});

describe("chatIndicator", () => {
  test("is empty for a read, muted or unknown conversation", () => {
    expect(chatIndicator(undefined)).toBeNull();
    expect(chatIndicator(row({}))).toBeNull();
    expect(chatIndicator(row({ muted: true, unread: 4 }))).toBeNull();
  });

  test("a muted channel still counts mentions, as Slack does", () => {
    expect(chatIndicator(row({ muted: true, unread: 4, mentions: 2 }))).toEqual(
      { kind: "count", count: 2 }
    );
  });

  test("counts every unread message in a DM", () => {
    expect(chatIndicator(row({ direct: true, unread: 3 }))).toEqual({
      kind: "count",
      count: 3,
    });
  });

  test("counts mentions in a channel", () => {
    expect(chatIndicator(row({ unread: 9, mentions: 2 }))).toEqual({
      kind: "count",
      count: 2,
    });
  });

  test("shows a dot for a channel with plain unread", () => {
    expect(chatIndicator(row({ unread: 4 }))).toEqual({ kind: "dot" });
  });
});

describe("countIndicator and unreadIndicator", () => {
  test("only show when there is something unread", () => {
    expect(countIndicator(0)).toBeNull();
    expect(countIndicator(5)).toEqual({ kind: "count", count: 5 });
    expect(unreadIndicator(false)).toBeNull();
    expect(unreadIndicator(true)).toEqual({ kind: "dot" });
  });
});

describe("chatAttention", () => {
  test("counts unread DMs and channel mentions, muted channels' mentions too, never muted DMs", () => {
    expect(chatAttention(row({ direct: true, unread: 3, mentions: 1 }))).toBe(
      3
    );
    expect(chatAttention(row({ unread: 3, mentions: 1 }))).toBe(1);
    expect(chatAttention(row({ muted: true, unread: 3, mentions: 1 }))).toBe(1);
    expect(chatAttention(row({ muted: true, direct: true, unread: 3 }))).toBe(
      0
    );
  });
});
