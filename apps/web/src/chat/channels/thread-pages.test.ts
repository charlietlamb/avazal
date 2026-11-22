import { describe, expect, test } from "bun:test";
import type { MessagePage, ThreadPage } from "@avazal/schema/chat/api/read";
import { threadsToLoad } from "@/chat/channels/thread-pages";

type Root = MessagePage["messages"][number];

const message = (
  id: string,
  thread: { rootId: string; replyCount: number; latest: string } | null,
  conversationId = "chcv_a"
) =>
  ({
    id,
    conversationId,
    sentAt: new Date("2026-09-01"),
    thread:
      thread === null
        ? null
        : {
            rootId: thread.rootId,
            replyCount: thread.replyCount,
            latestReplyAt: new Date(thread.latest),
          },
  }) as unknown as Root;

const repliedAt = (latest: string) =>
  ({
    root: message("x", null),
    replies: [{ sentAt: new Date(latest) }],
  }) as unknown as ThreadPage;

describe("threadsToLoad", () => {
  test("loads uncached and behind thread roots once, latest reply first", () => {
    const current = message("m1", {
      rootId: "m1",
      replyCount: 2,
      latest: "2026-10-01",
    });
    const behind = message("m5", {
      rootId: "m5",
      replyCount: 1,
      latest: "2026-11-02",
    });
    const uncached = message("m6", {
      rootId: "m6",
      replyCount: 4,
      latest: "2026-10-15",
    });
    const roots = [
      current,
      message("m2", null),
      message("m3", { rootId: "m3", replyCount: 0, latest: "2026-11-01" }),
      message("m4", { rootId: "m1", replyCount: 2, latest: "2026-11-01" }),
      behind,
      uncached,
      uncached,
    ];
    const cached: Record<string, ThreadPage> = {
      m1: repliedAt("2026-10-01"),
      m5: repliedAt("2026-10-20"),
    };
    expect(threadsToLoad(roots, ({ rootId }) => cached[rootId])).toEqual([
      { conversationId: "chcv_a", rootId: "m5" },
      { conversationId: "chcv_a", rootId: "m6" },
    ] as never);
  });
});
