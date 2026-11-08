import { expect, test } from "bun:test";
import { newRepliesAfter } from "./thread-unread";

const reply = (externalId: string, authorExternalId = "U2") => ({
  externalId,
  authorExternalId,
});

const replies = [reply("2"), reply("3", "ME"), reply("4"), reply("5")];

test("counts replies from others after the last read reply", () => {
  expect(newRepliesAfter(replies, "1", "3", "ME")).toBe(2);
});

test("a thread read only to its root counts every reply from others", () => {
  expect(newRepliesAfter(replies, "1", "1", "ME")).toBe(3);
});

test("a thread never read or read past a missing reply has no new replies", () => {
  expect(newRepliesAfter(replies, "1", null, "ME")).toBe(0);
  expect(newRepliesAfter(replies, "1", "gone", "ME")).toBe(0);
  expect(newRepliesAfter(replies, "1", "5", "ME")).toBe(0);
});
