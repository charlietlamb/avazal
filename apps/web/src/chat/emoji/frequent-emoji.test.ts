import { describe, expect, test } from "bun:test";
import { rankEmoji } from "@/chat/emoji/frequent-emoji";

describe("rankEmoji", () => {
  test("puts the most used first, then fills with the defaults", () => {
    expect(rankEmoji({ rocket: 2, tada: 5, eyes: 2 })).toEqual([
      "tada",
      "eyes",
      "rocket",
      "white_check_mark",
      "raised_hands",
      "fire",
      "+1",
      "pray",
    ]);
  });

  test("with no history it shows the defaults", () => {
    expect(rankEmoji({}).slice(0, 3)).toEqual([
      "eyes",
      "white_check_mark",
      "raised_hands",
    ]);
  });
});
