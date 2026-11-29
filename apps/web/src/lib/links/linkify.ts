export type LinkSegment =
  | { readonly kind: "text"; readonly start: number; readonly text: string }
  | {
      readonly kind: "link";
      readonly href: string;
      readonly start: number;
      readonly text: string;
    };

const WWW = /^www\./i;
const SCHEME = /^https?:\/\//i;
const CANDIDATES = /\b(?:https?:\/\/|www\.)[^\s<>"　-〿＀-￯]+/gi;
const TRAILING_PUNCTUATION = new Set(".,;:!?'\"*_");
const CLOSERS: Readonly<Record<string, string>> = {
  ")": "(",
  "]": "[",
  "}": "{",
};
const BRACKETS = new Set(Object.entries(CLOSERS).flat());

export const linkUrl = (text: string): string | null => {
  const trimmed = text.trim();
  if (!(SCHEME.test(trimmed) || WWW.test(trimmed))) {
    return null;
  }
  const candidate = WWW.test(trimmed) ? `https://${trimmed}` : trimmed;
  return URL.canParse(candidate) && new URL(candidate).hostname !== ""
    ? candidate
    : null;
};

const bracketCounts = (text: string) => {
  const counts = new Map<string, number>();
  for (const char of text) {
    if (BRACKETS.has(char)) {
      counts.set(char, (counts.get(char) ?? 0) + 1);
    }
  }
  return counts;
};

export const trimCandidate = (candidate: string): string => {
  const counts = bracketCounts(candidate);
  let end = candidate.length;
  while (end > 0) {
    const last = candidate.charAt(end - 1);
    const opener = CLOSERS[last];
    const unbalanced =
      opener !== undefined &&
      (counts.get(last) ?? 0) > (counts.get(opener) ?? 0);
    if (!(TRAILING_PUNCTUATION.has(last) || unbalanced)) {
      break;
    }
    counts.set(last, (counts.get(last) ?? 0) - 1);
    end -= 1;
  }
  return candidate.slice(0, end);
};

const linkOf = (candidate: string) => {
  const text = trimCandidate(candidate);
  const href = text.includes(".") ? linkUrl(text) : null;
  return href === null ? null : { href, text };
};

export const linkSegments = (text: string): readonly LinkSegment[] => {
  const segments: LinkSegment[] = [];
  let cursor = 0;
  for (const match of text.matchAll(CANDIDATES)) {
    const link = linkOf(match[0]);
    if (link === null) {
      continue;
    }
    if (match.index > cursor) {
      segments.push({
        kind: "text",
        start: cursor,
        text: text.slice(cursor, match.index),
      });
    }
    segments.push({ kind: "link", start: match.index, ...link });
    cursor = match.index + link.text.length;
  }
  if (cursor < text.length) {
    segments.push({ kind: "text", start: cursor, text: text.slice(cursor) });
  }
  return segments;
};
