import type { ChatEmoji } from "@avazal/schema/chat";
import catalog from "./emoji-catalog.json";

const STANDARD = new Map(Object.entries(catalog.glyphs));
const TONES: Readonly<Record<string, Readonly<Record<number, string>>>> =
  catalog.tones;
const STANDARD_NAMES = [...STANDARD.keys()];
export const EMOJI_CATEGORIES = catalog.categories;
export const standardEmojiNames = (): readonly string[] => STANDARD_NAMES;
const STANDARD_EMOJI: readonly string[] = EMOJI_CATEGORIES.flatMap(
  (category) => category.names
);

const searchText = (value: string) =>
  value
    .toLowerCase()
    .replaceAll(/[:_\s-]+/g, " ")
    .trim();
const aliases = new Map<string, string>();
for (const [name, glyph] of STANDARD) {
  aliases.set(glyph, `${aliases.get(glyph) ?? ""} ${searchText(name)}`);
}

export const searchEmojiNames = (query: string): readonly string[] => {
  const words = searchText(query).split(" ");
  return STANDARD_EMOJI.filter((name) => {
    const terms = aliases.get(STANDARD.get(name) ?? "") ?? "";
    return words.every((word) => terms.includes(word));
  });
};

export interface EmojiGlyph {
  readonly text: string | null;
  readonly url: string | null;
}

export type EmojiSet = ReadonlyMap<string, ChatEmoji>;

export const emojiSet = (emoji: readonly ChatEmoji[]): EmojiSet =>
  new Map(emoji.map((entry) => [entry.name, entry] as const));

export const withSkinTone = (
  glyph: EmojiGlyph,
  tone: number | undefined
): EmojiGlyph => {
  if (tone === undefined || glyph.text === null) {
    return glyph;
  }
  const text = TONES[glyph.text]?.[tone];
  return text === undefined ? glyph : { text, url: null };
};

export const emojiGlyph = (name: string, custom: EmojiSet): EmojiGlyph => {
  const [base = name, modifier] = name.split("::skin-tone-");
  let current = base;
  const visited = new Set<string>();
  while (!visited.has(current)) {
    visited.add(current);
    const entry = custom.get(current);
    if (entry?.url) {
      return { text: null, url: entry.url };
    }
    if (entry?.aliasFor) {
      current = entry.aliasFor;
      continue;
    }
    const text = STANDARD.get(current) ?? `:${name}:`;
    return withSkinTone(
      { text, url: null },
      modifier === undefined ? undefined : Number(modifier)
    );
  }
  return { text: `:${name}:`, url: null };
};

export const skinToneName = (
  name: string,
  custom: EmojiSet,
  tone: number | undefined
): string => {
  const base = name.split("::skin-tone-")[0] ?? name;
  const glyph = emojiGlyph(base, custom);
  return withSkinTone(glyph, tone).text === glyph.text
    ? base
    : `${base}::skin-tone-${tone}`;
};

const SHORTCODE = /:([a-z0-9_+-]+):(?::skin-tone-([2-6]):)?/g;
export const shortcodeText = (text: string) =>
  text.replace(SHORTCODE, (match, name: string, tone: string | undefined) => {
    const glyph = STANDARD.get(name);
    return glyph === undefined
      ? match
      : (withSkinTone(
          { text: glyph, url: null },
          tone === undefined ? undefined : Number(tone)
        ).text ?? match);
  });
