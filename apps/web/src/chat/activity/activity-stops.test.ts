import { describe, expect, test } from "bun:test";
import type {
  SidebarRow,
  ThreadPage,
  ThreadsPage,
} from "@avazal/schema/chat/api/read";
import { ConversationId } from "@avazal/schema/chat/ids";
import { activityStops } from "@/chat/activity/activity-stops";
import { listedThreads } from "@/chat/activity/open-thread";
import { slot } from "@/chat/data/chat-data";
import { threadRows } from "@/chat/messages/thread-rows";
import { FIXTURE_BOARD } from "@/components/dev/chat/fixtures/chat-fixture-store";
import { designThreadsPage } from "@/components/dev/chat/fixtures/chat-threads-fixture";
import { FIXTURE_NOW } from "@/components/dev/mail/fixtures/mail-fixture-builders";

const page = designThreadsPage(FIXTURE_BOARD, FIXTURE_NOW);
const [first, second, read, older] = page.threads;
const rootIds = (listed: ThreadsPage | null) =>
  listed?.threads.map((thread) => thread.root.id);

const openOf = (thread: NonNullable<typeof first>) => ({
  conversationId: thread.root.conversationId,
  threadId: thread.root.id,
});

const channel = (name: string, unread: number) =>
  ({
    conversation: { id: ConversationId.make(`chcv_${name}`) },
    unread,
    mentions: 0,
    muted: false,
    closed: false,
  }) as SidebarRow;

describe("listed threads", () => {
  test("lists only unread threads", () => {
    expect(first?.newReplies).toBeGreaterThan(0);
    expect(read?.newReplies).toBe(0);
    const data = { thread: slot<ThreadPage>(null), threads: slot(page) };
    expect(rootIds(listedThreads(data, null))).toEqual([
      first?.root.id,
      second?.root.id,
      older?.root.id,
    ]);
  });

  test("keeps the open thread in its place once read drops it from the page", () => {
    if (!(first && second && read && older)) {
      throw new Error("fixture threads missing");
    }
    const served = { ...page, threads: [first, second, older] };
    const data = { thread: slot(read), threads: slot(served) };
    expect(rootIds(listedThreads(data, openOf(read)))).toEqual([
      first.root.id,
      second.root.id,
      read.root.id,
      older.root.id,
    ]);
    const unloaded = { thread: slot<ThreadPage>(null), threads: slot(served) };
    expect(rootIds(listedThreads(unloaded, openOf(read)))).toEqual([
      first.root.id,
      second.root.id,
      older.root.id,
    ]);
  });
});

describe("activity stops", () => {
  test("J / K walk conversations and threads in list order; mark all read covers folded groups", () => {
    if (!first) {
      throw new Error("fixture thread missing");
    }
    const threads = threadRows({ ...page, threads: [first] });
    const stops = activityStops({
      list: {
        folded: new Set(["apps"]),
        groups: [
          { kind: "direct", rows: [channel("maya", 1)] },
          { kind: "threads", threads },
          { kind: "channels", rows: [channel("design", 2)] },
          { kind: "apps", rows: [channel("bot", 5)] },
        ],
        open: openOf(first),
      },
      tab: "unread",
    });
    expect(stops.stops.map((stop) => stop.id)).toEqual([
      "chcv_maya",
      first.root.id,
      "chcv_design",
    ]);
    expect(stops.unread.map((stop) => stop.id)).toEqual([
      "chcv_maya",
      first.root.id,
      "chcv_design",
      "chcv_bot",
    ]);
    expect(stops.open?.id).toBe(first.root.id);
    expect(stops.open?.read).toEqual({
      conversationId: first.root.conversationId,
      messageId: (first.replies.at(-1) ?? first.root).id,
      threadRootId: first.root.id,
    });
    expect(stops.stops[0]?.read).toBeNull();
  });
});
