const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

export function initials(primary: string, fallback = "") {
  const source = primary.trim() || fallback.trim();
  const [first = ""] = Array.from(
    segmenter.segment(source),
    (part) => part.segment
  );
  return first.toUpperCase();
}
