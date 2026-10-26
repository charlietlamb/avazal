import { describe, expect, test } from "bun:test";
import { labelRank, matchSpan, menuScore } from "@/command-menu/menu-score";

describe("menuScore", () => {
  test("matches when every search word appears in any order", () => {
    expect([
      menuScore("Data room access James Wu", "james data"),
      menuScore("Data room access James Wu", "remind"),
    ]).toEqual([1, 0]);
  });

  test("matches a conversation by the start of its name or of any word", () => {
    expect([
      menuScore("general", "gen"),
      menuScore("Maya Chen", "chen"),
      menuScore("design-review", "DESIGN"),
      menuScore("general", "random"),
    ]).toEqual([1, 1, 1, 0]);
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
