const WHITESPACE = /\s+/;

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

const graphemes = (text: string) =>
  Array.from(segmenter.segment(text), (part) => part.segment);

export function initials(primary: string, fallback = "", count: 1 | 2 = 2) {
  const source = primary.trim() || fallback;
  const parts = source.split(WHITESPACE).filter(Boolean);
  const letters =
    parts.length >= 2
      ? graphemes(parts[0]).slice(0, 1).concat(graphemes(parts[1]).slice(0, 1))
      : graphemes(source).slice(0, 2);
  return letters.slice(0, count).join("").toUpperCase();
}
