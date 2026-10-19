import { describe, expect, test } from "bun:test";
import { sortProgress } from "../src/domain/sort-progress";

const NOW = new Date("2026-10-19T12:00:00.000Z");
const minutesAgo = (minutes: number) =>
  new Date(NOW.getTime() - minutes * 60_000);

describe("sortProgress", () => {
  test("an importing mailbox always reports progress", () => {
    expect(
      sortProgress(
        {
          status: "Backfilling",
          backfillCompletedAt: null,
          sorted: 0,
          total: 0,
        },
        NOW
      )
    ).toEqual({ sorted: 0, total: 0 });
  });

  test("a finished import keeps reporting until sorting catches up", () => {
    expect([
      sortProgress(
        {
          status: "Live",
          backfillCompletedAt: minutesAgo(2),
          sorted: 120,
          total: 300,
        },
        NOW
      ),
      sortProgress(
        {
          status: "Live",
          backfillCompletedAt: minutesAgo(2),
          sorted: 300,
          total: 300,
        },
        NOW
      ),
      sortProgress(
        {
          status: "Live",
          backfillCompletedAt: minutesAgo(45),
          sorted: 299,
          total: 300,
        },
        NOW
      ),
    ]).toEqual([{ sorted: 120, total: 300 }, null, null]);
  });
});
