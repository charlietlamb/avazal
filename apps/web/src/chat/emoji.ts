import type { ChatEmoji } from "@avazal/schema/chat";
import { SkinTone } from "@avazal/schema/chat-rich-text";
import { Schema } from "effect";
import catalog from "./emoji-catalog.json";

const STANDARD: ReadonlyMap<string, string> = new Map(
  Object.entries(catalog.glyphs)
);
const TONES: Readonly<Record<string, Readonly<Record<number, string>>>> =
  catalog.tones;
const STANDARD_NAMES = [...STANDARD.keys()];
export const standardEmojiNames = (): readonly string[] => STANDARD_NAMES;
export const standardGlyph = (name: string) => STANDARD.get(name);

export interface EmojiGlyph {
  readonly text: string | null;
  readonly url: string | null;
}

export type EmojiSet = ReadonlyMap<string, ChatEmoji>;

const TONE_SEPARATOR = "::skin-tone-";
const isSkinTone = Schema.is(SkinTone);

export const splitSkinTone = (
  name: string
): { readonly base: string; readonly tone?: number } => {
  const [base = name, modifier] = name.split(TONE_SEPARATOR);
  const tone = Number(modifier);
  return modifier !== undefined && isSkinTone(tone) ? { base, tone } : { base };
};

export const withTone = (base: string, tone: number) =>
  `${base}${TONE_SEPARATOR}${tone}`;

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
  const { base, tone } = splitSkinTone(name);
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
    return withSkinTone({ text, url: null }, tone);
  }
  return { text: `:${name}:`, url: null };
};

export const skinToneName = (
  name: string,
  custom: EmojiSet,
  tone: number | undefined
): string => {
  const { base } = splitSkinTone(name);
  const glyph = emojiGlyph(base, custom);
  return tone === undefined || withSkinTone(glyph, tone).text === glyph.text
    ? base
    : withTone(base, tone);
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
