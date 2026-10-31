import { NBSP, ZERO_WIDTH_SPACE } from "@/chat/composer/chars";

export interface LinkShortcut {
  readonly end: number;
  readonly start: number;
  readonly text: string;
  readonly url: string;
}

export type LinkPart =
  | { readonly _tag: "Text"; readonly text: string }
  | { readonly _tag: "Link"; readonly text: string; readonly url: string };

const WWW = /^www\./i;
const SCHEME = /^https?:\/\//i;
const TRAILING_PUNCTUATION = /[.,;:!?'")\]]+$/;
const TYPED_TOKEN = /(?:^|[\s​])([^\s​]+) $/;
const MARKDOWN_LINK = /\[([^\]\n]+)\]\(([^\s()]+)\)$/;
const URLS = /(?:https?:\/\/|www\.)[^\s<>]+/gi;

export const linkUrl = (text: string): string | null => {
  const trimmed = text.trim();
  if (!(SCHEME.test(trimmed) || WWW.test(trimmed))) {
    return null;
  }
  const candidate = WWW.test(trimmed) ? `https://${trimmed}` : trimmed;
  try {
    const url = new URL(candidate);
    return url.hostname === "" ? null : candidate;
  } catch {
    return null;
  }
};

export const linkTarget = (text: string): string | null => {
  const trimmed = text.trim();
  if (SCHEME.test(trimmed)) {
    return linkUrl(trimmed);
  }
  const url = linkUrl(`https://${trimmed}`);
  return url !== null && trimmed.includes(".") && !trimmed.includes(" ")
    ? url
    : null;
};

const withoutPunctuation = (token: string) =>
  token.replace(TRAILING_PUNCTUATION, "");

const spaced = (text: string) => text.replaceAll(NBSP, " ");

export const typedLink = (textBeforeCaret: string): LinkShortcut | null => {
  const text = spaced(textBeforeCaret);
  const match = TYPED_TOKEN.exec(text);
  const token = match?.[1];
  if (match === null || token === undefined) {
    return null;
  }
  const core = withoutPunctuation(token);
  const url = linkUrl(core);
  if (url === null) {
    return null;
  }
  const start = text.length - token.length - 1;
  return { start, end: start + core.length, text: core, url };
};

export const markdownLink = (textBeforeCaret: string): LinkShortcut | null => {
  const text = spaced(textBeforeCaret);
  const match = MARKDOWN_LINK.exec(text);
  const label = match?.[1];
  const target = match?.[2];
  if (match === null || label === undefined || target === undefined) {
    return null;
  }
  const url = linkUrl(target);
  return url === null
    ? null
    : {
        start: text.length - match[0].length,
        end: text.length,
        text: label.replaceAll(ZERO_WIDTH_SPACE, ""),
        url,
      };
};

export const splitLinks = (text: string): readonly LinkPart[] => {
  const parts: LinkPart[] = [];
  let cursor = 0;
  for (const match of text.matchAll(URLS)) {
    const core = withoutPunctuation(match[0]);
    const url = linkUrl(core);
    if (url === null) {
      continue;
    }
    if (match.index > cursor) {
      parts.push({ _tag: "Text", text: text.slice(cursor, match.index) });
    }
    parts.push({ _tag: "Link", text: core, url });
    cursor = match.index + core.length;
  }
  if (cursor < text.length) {
    parts.push({ _tag: "Text", text: text.slice(cursor) });
  }
  return parts;
};
