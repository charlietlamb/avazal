import { NBSP, ZERO_WIDTH_SPACE } from "@/chat/composer/editor/chars";
import { linkSegments, linkUrl } from "@/lib/links/linkify";

export interface LinkShortcut {
  readonly end: number;
  readonly start: number;
  readonly text: string;
  readonly url: string;
}

export type LinkPart =
  | { readonly _tag: "Text"; readonly text: string }
  | { readonly _tag: "Link"; readonly text: string; readonly url: string };

const SCHEME = /^https?:\/\//i;
const TRAILING_PUNCTUATION = new Set([...".,;:!?'\")]"]);
const TYPED_TOKEN = /(?:^|[\s​])([^\s​]+) $/;
const MARKDOWN_LINK = /\[([^\]\n]+)\]\(([^\s()]+)\)$/;
const MARKDOWN_LINKS = /\[([^\]\n]+)\]\(([^\s()]+)\)/g;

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

const withoutPunctuation = (token: string) => {
  let end = token.length;
  while (end > 0 && TRAILING_PUNCTUATION.has(token.charAt(end - 1))) {
    end -= 1;
  }
  return token.slice(0, end);
};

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

export const splitLinks = (text: string): readonly LinkPart[] =>
  linkSegments(text).map((segment) =>
    segment.kind === "link"
      ? { _tag: "Link", text: segment.text, url: segment.href }
      : { _tag: "Text", text: segment.text }
  );

export const splitMarkdownLinks = (text: string): readonly LinkPart[] => {
  const parts: LinkPart[] = [];
  let cursor = 0;
  for (const match of text.matchAll(MARKDOWN_LINKS)) {
    const [whole, label = "", target = ""] = match;
    const url = linkUrl(target);
    if (url === null) {
      continue;
    }
    if (match.index > cursor) {
      parts.push({ _tag: "Text", text: text.slice(cursor, match.index) });
    }
    parts.push({ _tag: "Link", text: label, url });
    cursor = match.index + whole.length;
  }
  if (cursor < text.length) {
    parts.push({ _tag: "Text", text: text.slice(cursor) });
  }
  return parts;
};
