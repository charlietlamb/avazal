import catalog from "./emoji-catalog.json";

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
