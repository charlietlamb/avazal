import { describe, expect, test } from "bun:test";
import { emojiGlyph, withSkinTone } from "@/chat/emoji";

describe("withSkinTone", () => {
  test("adds the Fitzpatrick modifier for tones 2 to 6", () => {
    expect(withSkinTone(emojiGlyph("raised_hands", new Map()), 4)).toEqual({
      text: "🙌🏽",
      url: null,
    });
    expect(withSkinTone(emojiGlyph("wave", new Map()), 2).text).toBe("👋🏻");
  });

  test("leaves custom and unknown emoji alone", () => {
    expect(
      withSkinTone({ text: null, url: "https://emoji/parrot.gif" }, 3)
    ).toEqual({ text: null, url: "https://emoji/parrot.gif" });
    expect(withSkinTone(emojiGlyph("nope", new Map()), 3).text).toBe(":nope:");
  });
});
