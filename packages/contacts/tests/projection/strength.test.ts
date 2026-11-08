import { expect, test } from "bun:test";
import { strength } from "../../src/domain/strength";

const NOW = new Date("2026-10-21T12:00:00.000Z");
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000);

test("strength grades fixed histories", () => {
  expect({
    strong: strength(
      { sent: 12, received: 10, met: 0, lastAt: daysAgo(2) },
      NOW
    ),
    good: strength({ sent: 3, received: 3, met: 0, lastAt: daysAgo(40) }, NOW),
    weak: strength({ sent: 1, received: 0, met: 0, lastAt: daysAgo(400) }, NOW),
    none: strength({ sent: 0, received: 9, met: 0, lastAt: daysAgo(1) }, NOW),
  }).toEqual({ strong: "strong", good: "good", weak: "weak", none: "none" });
});

test("a busy history that went quiet is no longer strong", () => {
  expect(
    strength({ sent: 30, received: 30, met: 2, lastAt: daysAgo(200) }, NOW)
  ).toBe("weak");
});

test("meetings count toward strength", () => {
  expect(
    strength({ sent: 0, received: 0, met: 3, lastAt: daysAgo(5) }, NOW)
  ).toBe("good");
});
