import { expect, test } from "bun:test";
import { settlingPollMs } from "@/calendar/settling-poll";

test("polls every second at first, then backs off to thirty seconds", () => {
  expect([1, 2, 3, 4, 5, 6, 7, 50].map(settlingPollMs)).toEqual([
    1000, 2000, 4000, 8000, 16_000, 30_000, 30_000, 30_000,
  ]);
});
