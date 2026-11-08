import { describe, expect, test } from "bun:test";
import type {
  MessagePage,
  SidebarPage,
  SidebarRow,
} from "@avazal/schema/chat/api/read";
import {
  conversationsWorthWarming,
  threadsWorthWarming,
} from "@/chat/channels/conversation-prefetch";

const row = (
  id: string,
  {
    archived = false,
    closed = false,
    latest = null,
    mentions = 0,
    unread = 0,
  }: {
    readonly archived?: boolean;
    readonly closed?: boolean;
    readonly latest?: string | null;
    readonly mentions?: number;
    readonly unread?: number;
  } = {}
) =>
  ({
    conversation: {
      id,
      archived,
      latestMessageAt: latest === null ? null : new Date(latest),
    },
    unread,
    mentions,
    muted: false,
    closed,
  }) as unknown as SidebarRow;

describe("conversationsWorthWarming", () => {
  test("puts mentions, then unread, then the most recent first and skips closed or archived", () => {
    const sidebar = {
      rows: [
        row("chcv_old", { latest: "2026-10-01" }),
        row("chcv_new", { latest: "2026-11-01" }),
        row("chcv_unread", { unread: 3, latest: "2026-09-01" }),
        row("chcv_mention", { mentions: 1, unread: 1 }),
        row("chcv_closed", { closed: true, unread: 9 }),
        row("chcv_archived", { archived: true, unread: 9 }),
      ],
    } as unknown as SidebarPage;
    expect([...conversationsWorthWarming(sidebar)] as string[]).toEqual([
      "chcv_mention",
      "chcv_unread",
      "chcv_new",
      "chcv_old",
    ]);
  });
});

const message = (
  id: string,
  thread: { rootId: string; replyCount: number; latest: string } | null
) => ({
  id,
  thread:
    thread === null
      ? null
      : {
          rootId: thread.rootId,
          replyCount: thread.replyCount,
          latestReplyAt: new Date(thread.latest),
        },
});

describe("threadsWorthWarming", () => {
  test("keeps thread roots with replies, latest reply first", () => {
    const page = {
      messages: [
        message("m1", { rootId: "m1", replyCount: 2, latest: "2026-10-01" }),
        message("m2", null),
        message("m3", { rootId: "m3", replyCount: 0, latest: "2026-11-01" }),
        message("m4", { rootId: "m1", replyCount: 2, latest: "2026-11-01" }),
        message("m5", { rootId: "m5", replyCount: 1, latest: "2026-11-02" }),
      ],
    } as unknown as MessagePage;
    expect<readonly string[]>(threadsWorthWarming(page)).toEqual(["m5", "m1"]);
  });
});
