import { describe, expect, test } from "bun:test";
import { labelRank, matchesWords, matchSpan, rankBy } from "./match";

describe("matchesWords", () => {
  test("matches when every search word appears in any order", () => {
    expect([
      matchesWords("james data", "Data room access", "James Wu"),
      matchesWords("remind", "Data room access James Wu"),
      matchesWords("  ", "anything"),
    ]).toEqual([true, false, true]);
  });

  test("matches a conversation by the start of its name or of any word", () => {
    expect([
      matchesWords("gen", "general"),
      matchesWords("chen", "Maya Chen"),
      matchesWords("DESIGN", "design-review"),
      matchesWords("random", "general", null),
    ]).toEqual([true, true, true, false]);
  });
});

describe("matchSpan", () => {
  test("prefers a word start over an earlier match inside a word", () => {
    expect([
      matchSpan("design-reviews", "des"),
      matchSpan("Undesigned design", "des"),
      matchSpan("Undesigned", "des"),
      matchSpan("general", "xyz"),
      matchSpan("general", "  "),
    ]).toEqual([
      { start: 0, end: 3 },
      { start: 11, end: 14 },
      { start: 2, end: 5 },
      null,
      null,
    ]);
  });
});

describe("labelRank", () => {
  test("ranks a prefix over a word start over any match", () => {
    expect([
      labelRank("design", "des"),
      labelRank("Team design", "des"),
      labelRank("Undesigned", "des"),
      labelRank("Activity", "des"),
    ]).toEqual([3, 2, 1, 0]);
  });
});

describe("rankBy", () => {
  test("keeps matches only, prefix first, then word start, then shorter", () => {
    expect(
      rankBy(
        ["Undesigned", "Team design", "design review", "design", "Activity"],
        (label) => label,
        "des"
      )
    ).toEqual(["design", "design review", "Team design", "Undesigned"]);
  });

  test("keeps every item in order for an empty search", () => {
    expect(rankBy(["b", "a"], (label) => label, " ")).toEqual(["b", "a"]);
  });
});
