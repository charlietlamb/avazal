import { describe, expect, test } from "bun:test";
import { shortcodeText } from "@avazal/schema/chat/messages/emoji-text";
import {
  emojiGlyph,
  emojiSet,
  skinToneName,
  splitSkinTone,
  standardEmojiNames,
  withSkinTone,
  withTone,
} from "@/chat/emoji/emoji";
import { EMOJI_CATEGORIES, searchEmojiNames } from "@/chat/emoji/emoji-search";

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

test("resolves Slack standard aliases and long workspace alias chains", () => {
  const custom = emojiSet([
    { name: "black_square", url: null, aliasFor: "black_large_square" },
    ...Array.from({ length: 12 }, (_, index) => ({
      name: `alias_${index}`,
      url: null,
      aliasFor: index === 11 ? "black_square" : `alias_${index + 1}`,
    })),
  ]);
  expect(emojiGlyph("black_square", custom).text).toBe("⬛");
  expect(emojiGlyph("alias_0", custom).text).toBe("⬛");
});

test("cycles and missing aliases retain the requested shortcode", () => {
  const custom = emojiSet([
    { name: "a", url: null, aliasFor: "b" },
    { name: "b", url: null, aliasFor: "a" },
    { name: "missing", url: null, aliasFor: "unknown_target" },
  ]);
  expect(emojiGlyph("a", custom).text).toBe(":a:");
  expect(emojiGlyph("missing", custom).text).toBe(":missing:");
});

test("skin tones use valid Unicode sequences and reject unsupported tones", () => {
  expect(withSkinTone(emojiGlyph("woman-running", new Map()), 3).text).toBe(
    "🏃🏼‍♀️"
  );
  expect(withSkinTone(emojiGlyph("heart", new Map()), 3).text).toBe("❤️");
  for (const tone of [-1, 0, 1, 7, 2.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    expect(withSkinTone(emojiGlyph("wave", new Map()), tone).text).toBe("👋");
  }
});

test("every catalog entry and category resolves without a shortcode fallback", () => {
  expect(EMOJI_CATEGORIES).toHaveLength(8);
  expect(standardEmojiNames().length).toBeGreaterThan(1900);
  for (const name of standardEmojiNames()) {
    expect(emojiGlyph(name, new Map()).text).not.toBe(`:${name}:`);
  }
  for (const category of EMOJI_CATEGORIES) {
    expect(category.names.length).toBeGreaterThan(0);
    expect(new Set(category.names).size).toBe(category.names.length);
  }
});

test("alias graphs terminate and preserve workspace overrides across 64 chain lengths", () => {
  for (let length = 1; length <= 64; length++) {
    const entries = Array.from({ length }, (_, index) => ({
      name: `node_${index}`,
      url: null,
      aliasFor: index === length - 1 ? "wave" : `node_${index + 1}`,
    }));
    expect(emojiGlyph("node_0", emojiSet(entries)).text).toBe("👋");
    const custom = emojiSet([
      ...entries,
      { name: "wave", url: "https://emoji.example/wave.gif", aliasFor: null },
    ]);
    expect(emojiGlyph("node_0", custom).url).toBe(
      "https://emoji.example/wave.gif"
    );
    const cycle = emojiSet([
      ...entries,
      { name: "wave", url: null, aliasFor: "node_0" },
    ]);
    expect(emojiGlyph("node_0", cycle).text).toBe(":node_0:");
  }
});

test("Slack tone shortcodes convert once and unknown names stay intact", () => {
  expect(
    shortcodeText(":wave::skin-tone-3: :woman-running::skin-tone-4: :unknown:")
  ).toBe("👋🏼 🏃🏽‍♀️ :unknown:");
  expect(emojiGlyph("wave::skin-tone-3", new Map()).text).toBe("👋🏼");
});

test("arbitrary shortcode input cannot resolve object properties", () => {
  for (const name of [
    "constructor",
    "__proto__",
    "toString",
    "",
    "<img>",
    "wave::skin-tone-999",
  ]) {
    expect(typeof emojiGlyph(name, new Map()).text).toBe("string");
  }
  expect(shortcodeText(":constructor:")).toBe(":constructor:");
});

test("search matches aliases and words without duplicate glyphs", () => {
  expect(searchEmojiNames("thumbsup")).toContain("+1");
  expect(searchEmojiNames("woman running")).toContain("woman-running");
  expect(searchEmojiNames(":BLACK_LARGE_SQUARE:")).toContain(
    "black_large_square"
  );
  expect(searchEmojiNames("zzzz-no-such-emoji")).toEqual([]);
});

test("search matches related words and ranks shortcode matches first", () => {
  expect(searchEmojiNames("lol")).toContain("joy");
  expect(searchEmojiNames("happy").slice(0, 10)).toContain("grinning");
  expect(searchEmojiNames("cat").slice(0, 2)).toEqual(["cat", "smiley_cat"]);
  const yes = searchEmojiNames("yes");
  expect(yes.indexOf("+1")).toBeGreaterThan(-1);
  expect(yes.indexOf("+1")).toBeLessThan(yes.indexOf("eyes"));
});

test("changing a frequent emoji tone replaces rather than stacks modifiers", () => {
  expect(skinToneName("wave::skin-tone-3", new Map(), 6)).toBe(
    "wave::skin-tone-6"
  );
  expect(skinToneName("wave::skin-tone-3", new Map(), undefined)).toBe("wave");
  expect(skinToneName("heart", new Map(), 4)).toBe("heart");
});

test("skin tone names split into a base and a supported tone", () => {
  expect(splitSkinTone("wave::skin-tone-3")).toEqual({ base: "wave", tone: 3 });
  expect(splitSkinTone("wave")).toEqual({ base: "wave" });
  expect(splitSkinTone("wave::skin-tone-9")).toEqual({ base: "wave" });
  expect(withTone("wave", 5)).toBe("wave::skin-tone-5");
});

test("an emoji carrying its own image renders that image even when the workspace lacks it", () => {
  const url = "https://emoji.slack-edge.com/T0PARTNER/bufo-wave/4f2a9c.png";
  expect(emojiGlyph("bufo-wave", emojiSet([]))).toEqual({
    text: ":bufo-wave:",
    url: null,
  });
  expect(emojiGlyph("bufo-wave", emojiSet([]), url)).toEqual({
    text: null,
    url,
  });
});
