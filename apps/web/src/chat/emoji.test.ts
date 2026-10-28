import { describe, expect, test } from "bun:test";
import { emojiGlyph, emojiSet, withSkinTone } from "@/chat/emoji";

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

test("workspace aliases render their custom image", () => {
  const custom = emojiSet([
    {
      name: "partyparrot",
      url: "https://emoji.example/parrot.gif",
      aliasFor: null,
    },
    { name: "parrot", url: null, aliasFor: "partyparrot" },
  ]);
  expect(emojiGlyph("parrot", custom)).toEqual({
    text: null,
    url: "https://emoji.example/parrot.gif",
  });
});
