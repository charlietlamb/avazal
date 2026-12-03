import { describe, expect, test } from "bun:test";
import type {
  SidebarRow,
  ThreadPage,
  ThreadsPage,
} from "@avazal/schema/chat/api/read";
import { ConversationId } from "@avazal/schema/chat/ids";
import { groupItems } from "@/chat/activity/activity-groups";
import { itemKey, openKey } from "@/chat/activity/activity-open";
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

const timestampTwins = () => {
  if (!(first && second)) {
    throw new Error("fixture threads missing");
  }
  const { id, sentAt } = first.root;
  const thread = second.root.thread && { ...second.root.thread, rootId: id };
  return [
    first,
    {
      ...second,
      root: { ...second.root, id, sentAt, thread },
      replies: second.replies.map((reply) => ({ ...reply, thread })),
    },
  ] as const;
};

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

  test("keeps only the requested read thread when another shares its timestamp", () => {
    const [other, requested] = timestampTwins();
    const data = {
      thread: slot({ ...requested, newReplies: 0 }),
      threads: slot({ ...page, threads: [{ ...other, newReplies: 0 }] }),
    };

    expect(listedThreads(data, openOf(requested))?.threads.map(openOf)).toEqual(
      [openOf(requested)]
    );
  });

  test("does not hold a thread from the previous pane with the same timestamp", () => {
    const [other, requested] = timestampTwins();
    const data = {
      thread: slot(other),
      threads: slot({ ...page, threads: [] }),
    };

    expect(listedThreads(data, openOf(requested))?.threads.map(openOf)).toEqual(
      []
    );
  });
});

describe("activity stops", () => {
  test("selects a muted unread DM without treating muted channel traffic as attention", () => {
    const row = channel("maya", 1);
    const dm = {
      ...row,
      conversation: { ...row.conversation, kind: "dm" as const },
      muted: true,
    };
    const { stops, unread } = activityStops({
      list: {
        folded: new Set(),
        groups: [
          { kind: "direct", rows: [dm] },
          { kind: "muted", rows: [{ ...channel("design", 1), muted: true }] },
        ],
        open: null,
      },
      tab: "all",
    });

    expect(stops).toHaveLength(2);
    expect(unread.map((stop) => stop.id)).toEqual([dm.conversation.id]);
  });

  test("rows and keyboard stops distinguish threads sharing a timestamp", () => {
    const [other, requested] = timestampTwins();
    const threads = threadRows({ ...page, threads: [other, requested] });
    const group = { kind: "threads", threads } as const;
    const keys = groupItems(group).map(itemKey);
    const { open, stops } = activityStops({
      list: {
        folded: new Set(),
        groups: [group],
        open: openOf(requested),
      },
      tab: "unread",
    });

    expect(new Set(keys).size).toBe(2);
    expect(stops.map((stop) => stop.id)).toEqual(keys);
    expect(stops.findIndex((stop) => stop.id === open?.id)).toBe(1);
    expect(open?.view).toMatchObject(openOf(requested));
    expect(open?.read).toEqual({
      conversationId: requested.root.conversationId,
      messageId: (requested.replies.at(-1) ?? requested.root).id,
      threadRootId: requested.root.id,
    });
  });

  test("J / K walk conversations and threads in list order, skipping folded groups", () => {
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
    const threadKey = openKey(openOf(first));
    expect(stops.stops.map((stop) => stop.id)).toEqual([
      "chcv_maya",
      threadKey,
      "chcv_design",
    ]);
    expect(stops.open?.id).toBe(threadKey);
    expect(stops.open?.read).toEqual({
      conversationId: first.root.conversationId,
      messageId: (first.replies.at(-1) ?? first.root).id,
      threadRootId: first.root.id,
    });
    expect(stops.stops[0]?.read).toBeNull();
  });
});
