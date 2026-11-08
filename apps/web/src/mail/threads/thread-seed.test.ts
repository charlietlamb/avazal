import { expect, test } from "bun:test";
import { messageLayout } from "@/mail/email/text/message-layout";
import { PLACEHOLDER_THREAD } from "@/mail/list/placeholder-rows";
import { seedDetail } from "@/mail/threads/thread-seed";

const shape = (messageCount: number) => {
  const layout = messageLayout({
    messages: seedDetail({ ...PLACEHOLDER_THREAD, messageCount }).messages,
    open: new Set(),
    unfolded: false,
  });
  return layout.kind === "solo"
    ? ["solo"]
    : layout.entries.map((entry) => entry.kind);
};

test("a one message thread seeds a solo layout", () => {
  expect(shape(1)).toEqual(["solo"]);
});

test("a long thread seeds the same rows and fold the loaded thread shows", () => {
  expect(shape(6)).toEqual([
    "collapsed",
    "fold",
    "collapsed",
    "collapsed",
    "expanded",
  ]);
});

test("the seed keeps the row's subject and sender for the reader header", () => {
  const detail = seedDetail(PLACEHOLDER_THREAD);
  expect(detail.thread.subject).toBe("Loading this conversation");
  expect(detail.messages.at(-1)?.from).toBe("Alex Morgan");
});
