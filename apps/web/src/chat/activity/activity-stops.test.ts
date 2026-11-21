import { describe, expect, test } from "bun:test";
import type {
  SidebarRow,
  ThreadPage,
  ThreadsPage,
} from "@avazal/schema/chat/api/read";
import { ConversationId } from "@avazal/schema/chat/ids";
import { activityStops } from "@/chat/activity/activity-stops";
import { listedThreads, openThread } from "@/chat/activity/open-thread";
import { slot } from "@/chat/data/chat-data";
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

describe("listed threads", () => {
  test("lists only unread threads and opens the newest one", () => {
    expect(first?.newReplies).toBeGreaterThan(0);
    expect(read?.newReplies).toBe(0);
    const data = { thread: slot<ThreadPage>(null), threads: slot(page) };
    expect(rootIds(listedThreads(data, null))).toEqual([
      first?.root.id,
      second?.root.id,
      older?.root.id,
    ]);
    expect(openThread({ kind: "activity", tab: "threads" }, page)).toEqual(
      first && openOf(first)
    );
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
  const list = { groups: [], openId: null, shown: [] };

  test("thread stops read the thread up to its latest reply, not the channel", () => {
    if (!first) {
      throw new Error("fixture thread missing");
    }
    const stops = activityStops({
      list,
      now: FIXTURE_NOW,
      page: listedThreads(
        { thread: slot<ThreadPage>(null), threads: slot(page) },
        null
      ),
      tab: "threads",
      thread: openOf(first),
    });
    expect(stops.open?.read).toEqual({
      conversationId: first.root.conversationId,
      messageId: (first.replies.at(-1) ?? first.root).id,
      threadRootId: first.root.id,
    });
    expect(stops.unread).toEqual(stops.stops);
    expect(stops.stops).toHaveLength(3);
  });

  test("mark all read covers folded groups, J / K only what is shown", () => {
    const row = (name: string, unread: number) =>
      ({
        conversation: { id: ConversationId.make(`chcv_${name}`) },
        unread,
        mentions: 0,
        muted: false,
        closed: false,
      }) as SidebarRow;
    const shown = [row("design", 2), row("quiet", 0)];
    const folded = [row("eng", 5)];
    const stops = activityStops({
      list: {
        groups: [
          { kind: "channels", rows: shown },
          { kind: "apps", rows: folded },
        ],
        openId: ConversationId.make("chcv_design"),
        shown,
      },
      now: FIXTURE_NOW,
      page: null,
      tab: "unread",
      thread: null,
    });
    expect(stops.stops.map((stop) => stop.id)).toEqual([
      "chcv_design",
      "chcv_quiet",
    ]);
    expect(stops.unread.map((stop) => stop.id)).toEqual([
      "chcv_design",
      "chcv_eng",
    ]);
    expect(stops.unread.every((stop) => stop.read === null)).toBe(true);
  });
});
