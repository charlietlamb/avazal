import { describe, expect, test } from "bun:test";
import type { FollowedThread, ThreadsPage } from "@avazal/schema/chat-api";
import { ExternalId } from "@avazal/schema/chat-ids";
import { placeholderActivity } from "@/chat/placeholders";
import { repliesLabel, threadDays, withNewReplies } from "@/chat/thread-rows";

const ZONE = "Europe/London";
const NOW = new Date("2026-10-21T15:00:00Z");

const followed = (
  at: string,
  replyCount: number,
  newReplies: number
): FollowedThread => {
  const [message] = placeholderActivity(NOW).items.map((item) => item.message);
  if (message === undefined) {
    throw new Error("placeholder message missing");
  }
  const root = {
    ...message,
    id: ExternalId.make(at),
    thread: {
      rootId: ExternalId.make(at),
      replyCount,
      replyMemberIds: [],
      latestReplyAt: new Date(at),
      broadcast: false,
      locked: false,
      following: true,
      rootPreview: null,
    },
  };
  return { root, replies: [], members: [], newReplies };
};

const page: ThreadsPage = {
  threads: [
    followed("2026-10-21T10:31:00Z", 4, 2),
    followed("2026-10-21T09:12:00Z", 3, 0),
    followed("2026-10-20T16:18:00Z", 1, 1),
    followed("2026-10-19T12:00:00Z", 8, 0),
  ],
  conversations: [],
};

describe("threadDays", () => {
  test("groups followed threads by the day of their latest reply", () => {
    expect(
      threadDays(page, NOW, ZONE).map((day) => [
        day.label,
        day.items.map((row) => [row.replyCount, row.newReplies]),
      ])
    ).toEqual([
      [
        "Today",
        [
          [4, 2],
          [3, 0],
        ],
      ],
      ["Yesterday", [[1, 1]]],
      ["Monday", [[8, 0]]],
    ]);
  });

  test("targets the thread of each root", () => {
    const [today] = threadDays(page, NOW, ZONE);
    expect(today?.items[0]?.target).toEqual({
      kind: "conversation",
      conversationId: page.threads[0]?.root.conversationId,
      threadId: page.threads[0]?.root.id,
    });
  });
});

describe("withNewReplies", () => {
  test("counts threads with new replies", () => {
    expect(withNewReplies(page)).toBe(2);
  });
});

describe("repliesLabel", () => {
  test("pluralises reply counts", () => {
    expect(repliesLabel(1)).toBe("1 reply");
    expect(repliesLabel(4)).toBe("4 replies");
  });
});
