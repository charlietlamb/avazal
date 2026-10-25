import { expect, test } from "bun:test";
import { Duration } from "effect";
import { budgetOf, pageLimit } from "../src/tiers";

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
    interval: Duration.millis(1200),
  });
  expect(budgetOf("users.list", true)).toEqual({
    bucket: "tier2:users.list",
    interval: Duration.seconds(3),
  });
});

test("unlisted history pages are capped at 15 messages", () => {
  expect([
    pageLimit("conversations.history", false, 100),
    pageLimit("conversations.history", true, 100),
    pageLimit("users.list", false, 200),
  ]).toEqual([15, 100, 200]);
});
