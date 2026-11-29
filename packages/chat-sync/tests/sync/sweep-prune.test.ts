import { describe, expect, test } from "bun:test";
import { pruneDue } from "../../src/services/reconcile/sweep";

const hour = Date.parse("2026-11-29T17:00:00Z");
const minutes = (count: number) => hour + count * 60_000;

describe("sweep prune gate", () => {
  test("only the sweep in the first five minutes of each hour prunes", () => {
    expect(
      [0, 2, 4.99, 5, 30, 55, 59.99, 60, 64].map((at) => pruneDue(minutes(at)))
    ).toEqual([true, true, true, false, false, false, false, true, true]);
  });

  test("a five-minute schedule prunes once an hour at any phase", () => {
    const due = (offset: number) =>
      Array.from({ length: 24 }, (_, sweep) =>
        pruneDue(minutes(offset + sweep * 5))
      ).filter(Boolean).length;
    expect([0, 1.5, 3, 4.9].map(due)).toEqual([2, 2, 2, 2]);
  });
});
