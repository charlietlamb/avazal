const WHITESPACE = /\s+/;

export function initials(primary: string, fallback = "", count: 1 | 2 = 2) {
  const source = primary.trim() || fallback;
  const parts = source.split(WHITESPACE).filter(Boolean);
  const letters =
    parts.length >= 2 ? parts[0][0] + parts[1][0] : source.slice(0, 2);
  return letters.slice(0, count).toUpperCase();
}
