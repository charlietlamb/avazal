import { describe, expect, test } from "bun:test";
import {
  NO_SIDEBAR_THREADS,
  type SidebarRow,
} from "@avazal/schema/chat/api/read";
import { type ChatUnread, chatAttention } from "@/chat/sidebar/sidebar-unread";
import {
  chatIndicator,
  chatRailAttention,
  countIndicator,
  rowsAttention,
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
  test("is empty for a read, unknown or only ordinarily unread muted channel", () => {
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

  test("counts unread messages even when a DM is muted", () => {
    expect(
      chatIndicator(row({ direct: true, muted: true, unread: 3 }))
    ).toEqual({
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
  test("counts unread DMs and channel mentions regardless of mute", () => {
    expect(chatAttention(row({ direct: true, unread: 3, mentions: 1 }))).toBe(
      3
    );
    expect(chatAttention(row({ unread: 3, mentions: 1 }))).toBe(1);
    expect(chatAttention(row({ muted: true, unread: 3, mentions: 1 }))).toBe(1);
    expect(chatAttention(row({ muted: true, direct: true, unread: 3 }))).toBe(
      3
    );
  });
});

test("archived channels don't contribute mentions or unread dots to aggregate badges", () => {
  const channel = {
    conversation: { archived: true, kind: "channel" },
    unread: 4,
    mentions: 2,
    muted: false,
    closed: false,
  } as SidebarRow;
  const liveChannel = {
    ...channel,
    conversation: { ...channel.conversation, archived: false },
    mentions: 1,
  };
  expect(rowsAttention([channel, liveChannel])).toBe(1);
  expect(
    chatRailAttention([{ rows: [channel], threads: NO_SIDEBAR_THREADS }])
  ).toEqual({ count: 0, unread: false });
  expect(
    chatRailAttention([
      {
        rows: [channel, { ...liveChannel, mentions: 0 }],
        threads: NO_SIDEBAR_THREADS,
      },
    ])
  ).toEqual({ count: 0, unread: true });
});
