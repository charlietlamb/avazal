import { expect, test } from "bun:test";
import { Duration } from "effect";
import { budgetOf, pageLimit, retriesSafely } from "../src/transport/tiers";

test("unlisted history and replies each get one call a minute", () => {
  const history = budgetOf("conversations.history", false);
  const replies = budgetOf("conversations.replies", false);
  expect([history.bucket, replies.bucket]).toEqual([
    "unlisted:conversations.history",
    "unlisted:conversations.replies",
  ]);
  expect([
    Duration.toSeconds(history.interval),
    Duration.toSeconds(replies.interval),
  ]).toEqual([60, 60]);
});

test("listed apps use the published tier per method", () => {
  expect(budgetOf("conversations.history", true)).toEqual({
    bucket: "tier3:conversations.history",
    burst: 5,
    interval: Duration.millis(1200),
  });
  expect(budgetOf("users.list", true)).toEqual({
    bucket: "tier2:users.list",
    burst: 3,
    interval: Duration.seconds(3),
  });
});

test("unlisted history never bursts past one call a minute", () => {
  expect(budgetOf("conversations.history", false).burst).toBe(1);
});

test("unlisted history pages are capped at 15 messages", () => {
  expect([
    pageLimit("conversations.history", false, 100),
    pageLimit("conversations.history", true, 100),
    pageLimit("users.list", false, 200),
  ]).toEqual([15, 100, 200]);
});

test("only reads and set-style writes are retried after an ambiguous failure", () => {
  const neverRetried = [
    "chat.postMessage",
    "chat.scheduleMessage",
    "chat.update",
    "chat.delete",
    "files.completeUploadExternal",
    "files.getUploadURLExternal",
    "conversations.create",
    "reactions.add",
    "pins.add",
    "oauth.v2.access",
    "views.open",
    "views.publish",
    "views.update",
    "chat.unfurl",
  ] as const;
  const retried = [
    "conversations.history",
    "conversations.open",
    "conversations.mark",
    "users.list",
    "auth.test",
  ] as const;
  expect(neverRetried.filter(retriesSafely)).toEqual([]);
  expect(retried.every(retriesSafely)).toBe(true);
});
