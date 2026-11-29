import { expect, test } from "bun:test";
import { FOLLOWED_THREADS_MAX } from "@avazal/schema/chat/sidebar/followed-threads";
import { Option, Schema } from "effect";
import { followedThreadRefs } from "../../../src/mapping/history/followed-threads";
import {
  THREAD_SUBSCRIPTIONS_MAX_PAGES,
  THREAD_SUBSCRIPTIONS_PAGE_SIZE,
  ThreadSubscriptionsPage,
  threadSubscriptionsParams,
} from "../../../src/schemas/messages/thread-subscriptions";
import { nextCursor } from "../../../src/transport/cursor-stream";

const decodePage = Schema.decodeUnknownSync(ThreadSubscriptionsPage);

test("dedupes by conversation and root, keeping the latest read marker", () => {
  expect(
    followedThreadRefs([
      { channel_id: "C1", timestamp: "1.1", last_read: "0000000000.000000" },
      { channel_id: "C1", timestamp: "1.1", last_read: "1.2" },
      { channel_id: "C1", timestamp: "2.1" },
      { channel_id: "C2", timestamp: "1.1", last_read: "" },
    ])
  ).toEqual([
    {
      conversationId: "C1",
      rootId: "1.1",
      lastRead: { messageId: "1.2", at: "1970-01-01T00:00:01.200Z" },
    },
    { conversationId: "C1", rootId: "2.1", lastRead: null },
    { conversationId: "C2", rootId: "1.1", lastRead: null },
  ]);
});

test("any all-zero last_read is unread", () => {
  expect(
    followedThreadRefs([
      { channel_id: "C1", timestamp: "1.1", last_read: "0.0" },
    ])
  ).toEqual([{ conversationId: "C1", rootId: "1.1", lastRead: null }]);
});

test("a page without subscriptions decodes empty and ends pagination", () => {
  const page = decodePage({ ok: true });
  expect(page.subscriptions).toEqual([]);
  expect(nextCursor(page)).toEqual(Option.none());
  expect(
    nextCursor(decodePage({ response_metadata: { next_cursor: "abc" } }))
  ).toEqual(Option.some("abc"));
});

test("params carry the cursor only after the first page", () => {
  expect(threadSubscriptionsParams("")).not.toHaveProperty("cursor");
  expect(threadSubscriptionsParams("abc")).toMatchObject({ cursor: "abc" });
  expect(THREAD_SUBSCRIPTIONS_MAX_PAGES * THREAD_SUBSCRIPTIONS_PAGE_SIZE).toBe(
    FOLLOWED_THREADS_MAX
  );
});
