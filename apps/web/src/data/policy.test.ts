import { expect, test } from "bun:test";
import { backoffPoll, POLL, pollWhile } from "@/data/policy";

test("polls every second at first, then backs off to thirty seconds", () => {
  expect([1, 2, 3, 4, 5, 6, 7, 50].map(backoffPoll)).toEqual([
    1000, 2000, 4000, 8000, 16_000, 30_000, 30_000, 30_000,
  ]);
});

test("polls only while the loaded data is busy", () => {
  const interval = pollWhile((busy: boolean) => busy, POLL.syncing);
  expect(interval({ state: { data: true } })).toBe(POLL.syncing);
  expect(interval({ state: { data: false } })).toBe(false);
  expect(interval({ state: { data: undefined } })).toBe(false);
});
