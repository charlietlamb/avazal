import catalog from "./emoji-catalog.json";
import {
  type Inline,
  inlineText,
  type MemberNameOf,
  type RichText,
} from "./rich-text";

export const STANDARD_GLYPHS: ReadonlyMap<string, string> = new Map(
  Object.entries(catalog.glyphs)
);

const TONES: Readonly<Record<string, Readonly<Record<number, string>>>> =
  catalog.tones;

export const toneGlyph = (glyph: string, tone: number): string | undefined =>
  TONES[glyph]?.[tone];

const SHORTCODE = /:([a-z0-9_+-]+):(?::skin-tone-([2-6]):)?/g;

export const shortcodeText = (text: string) =>
  text.replace(SHORTCODE, (match, name: string, tone: string | undefined) => {
    const glyph = STANDARD_GLYPHS.get(name);
    if (glyph === undefined) {
      return match;
    }
    return tone === undefined
      ? glyph
      : (toneGlyph(glyph, Number(tone)) ?? glyph);
  });

const displayInline = (inline: Inline, nameOf?: MemberNameOf): string => {
  if (inline._tag === "Emoji") {
    const token = `:${inline.name}:`;
    if (inline.url !== undefined) {
      return token;
    }
    return shortcodeText(
      inline.skinTone === undefined
        ? token
        : `${token}:skin-tone-${inline.skinTone}:`
    );
  }
  return inlineText(inline, nameOf);
};

export const displayText = (content: RichText, nameOf?: MemberNameOf): string =>
  content.blocks
    .map((block) => {
      const text = (inlines: readonly Inline[]) =>
        inlines.map((inline) => displayInline(inline, nameOf)).join("");
      return block._tag === "List"
        ? block.items.map(text).join("\n")
        : text(block.inlines);
    })
    .join("\n");
