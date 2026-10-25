import { describe, expect, test } from "bun:test";
import { menuScore } from "@/command-menu/menu-score";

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
