export type PlainSegment =
  | { readonly kind: "text"; readonly start: number; readonly text: string }
  | {
      readonly kind: "link";
      readonly href: string;
      readonly start: number;
      readonly text: string;
    };

const CANDIDATE =
  /\b(?:https?:\/\/|www\.)[^\s<>"\u3000-\u303f\uff00-\uffef]+/gi;
const TRAILING_PUNCTUATION = /[.,;:!?'"*_]+$/;
const CLOSERS: Readonly<Record<string, string>> = {
  ")": "(",
  "]": "[",
  "}": "{",
};

const count = (text: string, character: string) =>
  text.split(character).length - 1;

const trimUrl = (candidate: string): string => {
  const trimmed = candidate.replace(TRAILING_PUNCTUATION, "");
  const last = trimmed.at(-1) ?? "";
  const opener = CLOSERS[last];
  if (opener !== undefined && count(trimmed, last) > count(trimmed, opener)) {
    return trimUrl(trimmed.slice(0, -1));
  }
  return trimmed;
};

const hrefOf = (url: string) =>
  url.toLowerCase().startsWith("www.") ? `http://${url}` : url;

export const plainSegments = (text: string): readonly PlainSegment[] => {
  const segments: PlainSegment[] = [];
  let cursor = 0;
  for (const match of text.matchAll(CANDIDATE)) {
    const url = trimUrl(match[0]);
    if (url.includes(".") && url.length > "www.".length) {
      if (match.index > cursor) {
        segments.push({
          kind: "text",
          start: cursor,
          text: text.slice(cursor, match.index),
        });
      }
      segments.push({
        kind: "link",
        href: hrefOf(url),
        start: match.index,
        text: url,
      });
      cursor = match.index + url.length;
    }
  }
  if (cursor < text.length) {
    segments.push({ kind: "text", start: cursor, text: text.slice(cursor) });
  }
  return segments;
};
