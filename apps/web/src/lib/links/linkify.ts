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
const TRAILING_PUNCTUATION = /[.,;:!?'"*_]+$/;
const CLOSERS: Readonly<Record<string, string>> = {
  ")": "(",
  "]": "[",
  "}": "{",
};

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

const count = (text: string, character: string) =>
  text.split(character).length - 1;

const trimCandidate = (candidate: string): string => {
  const trimmed = candidate.replace(TRAILING_PUNCTUATION, "");
  const last = trimmed.at(-1) ?? "";
  const opener = CLOSERS[last];
  return opener !== undefined && count(trimmed, last) > count(trimmed, opener)
    ? trimCandidate(trimmed.slice(0, -1))
    : trimmed;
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
