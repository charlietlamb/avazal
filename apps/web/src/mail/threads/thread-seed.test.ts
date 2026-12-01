import { expect, test } from "bun:test";
import { PLACEHOLDER_THREAD } from "@/mail/list/placeholder-rows";
import { seedDetail } from "@/mail/threads/thread-seed";

test("the seed has one placeholder message per message in the thread", () => {
  expect(
    seedDetail({ ...PLACEHOLDER_THREAD, messageCount: 6 }).messages
  ).toHaveLength(6);
  expect(
    seedDetail({ ...PLACEHOLDER_THREAD, messageCount: 0 }).messages
  ).toHaveLength(1);
});

test("the seed keeps the row's subject and sender for the reader header", () => {
  const detail = seedDetail(PLACEHOLDER_THREAD);
  expect(detail.thread.subject).toBe("Loading this conversation");
  expect(detail.messages.at(-1)?.from).toBe("Alex Morgan");
});
