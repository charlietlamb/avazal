import type { Inline, TextStyle } from "@avazal/schema/chat/messages/rich-text";
import { ZERO_WIDTH_SPACE } from "@/chat/composer/editor/chars";
import { splitMarkdownLinks } from "@/chat/composer/rich-text/links";
import {
  type StyleKey,
  styleField,
} from "@/chat/composer/rich-text/text-styles";

export interface MarkupSpan {
  readonly end: number;
  readonly inner: string;
  readonly start: number;
  readonly style: StyleKey;
}

const MARKERS: readonly (readonly [string, StyleKey])[] = [
  ["**", "bold"],
  ["~~", "strike"],
  ["*", "bold"],
  ["_", "italic"],
  ["~", "strike"],
  ["`", "code"],
];

const OPENS = /[\s(\u200B]/u;
const CLOSES = /[\s.,;:!?)'"\u200B]/u;
const SPACE = /\s/u;

const opensAt = (text: string, at: number) =>
  at === 0 || OPENS.test(text.charAt(at - 1));

const closesAt = (text: string, at: number) =>
  at === text.length || CLOSES.test(text.charAt(at));

const visible = (text: string) => text.replaceAll(ZERO_WIDTH_SPACE, "");

const positions = (text: string, needle: string) => {
  const found: number[] = [];
  for (
    let at = text.indexOf(needle);
    at !== -1;
    at = text.indexOf(needle, at + 1)
  ) {
    found.push(at);
  }
  return found;
};

const firstAfter = (sorted: readonly number[], after: number) => {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if ((sorted[middle] ?? 0) > after) {
      high = middle;
    } else {
      low = middle + 1;
    }
  }
  return sorted[low] ?? -1;
};

type Closing = (marker: string, from: number) => number;

const closings = (text: string): Closing => {
  const newlines = positions(text, "\n");
  const markers = new Map<string, readonly number[]>();
  const closes = (marker: string, at: number) =>
    !SPACE.test(text.charAt(at - 1)) && closesAt(text, at + marker.length);
  const candidates = (marker: string) => {
    const known = markers.get(marker);
    if (known !== undefined) {
      return known;
    }
    const all = positions(text, marker);
    const kept = marker === "`" ? all : all.filter((at) => closes(marker, at));
    markers.set(marker, kept);
    return kept;
  };
  return (marker, from) => {
    const lineEnd = firstAfter(newlines, from - 1);
    const limit = lineEnd === -1 ? text.length : lineEnd;
    const at = firstAfter(candidates(marker), from);
    return at !== -1 && at < limit && closes(marker, at) ? at : -1;
  };
};

const spanAt = (
  text: string,
  start: number,
  closing: Closing
): MarkupSpan | null => {
  const found = MARKERS.find(([marker]) => text.startsWith(marker, start));
  if (found === undefined || !opensAt(text, start)) {
    return null;
  }
  const [marker, style] = found;
  const from = start + marker.length;
  const first = text.charAt(from);
  if (first === "" || SPACE.test(first) || first === marker.charAt(0)) {
    return null;
  }
  const at = closing(marker, from);
  const inner = at === -1 ? "" : visible(text.slice(from, at));
  return inner.trim() === ""
    ? null
    : { start, end: at + marker.length, inner, style };
};

const spans = (text: string): readonly MarkupSpan[] => {
  const found: MarkupSpan[] = [];
  const closing = closings(text);
  let at = 0;
  while (at < text.length) {
    const span = spanAt(text, at, closing);
    if (span === null) {
      at += 1;
    } else {
      found.push(span);
      at = span.end;
    }
  }
  return found;
};

export const closingSpan = (textBeforeCaret: string): MarkupSpan | null => {
  const last = spans(textBeforeCaret).at(-1);
  return last?.end === textBeforeCaret.length ? last : null;
};

const plain = (text: string, style: TextStyle): readonly Inline[] =>
  style.code
    ? [{ _tag: "Text", text, ...styleField(style) }]
    : splitMarkdownLinks(text).map((part) =>
        part._tag === "Link"
          ? {
              _tag: "Link",
              url: part.url,
              ...(part.text === part.url ? {} : { text: part.text }),
              ...styleField(style),
            }
          : { _tag: "Text", text: part.text, ...styleField(style) }
      );

export const parseInlines = (
  text: string,
  style: TextStyle = {}
): readonly Inline[] => {
  const out: Inline[] = [];
  const append = (inlines: readonly Inline[]) => {
    for (const inline of inlines) {
      out.push(inline);
    }
  };
  let cursor = 0;
  for (const span of spans(text)) {
    if (span.start > cursor) {
      append(plain(text.slice(cursor, span.start), style));
    }
    const inner = { ...style, [span.style]: true };
    append(
      span.style === "code"
        ? plain(span.inner, inner)
        : parseInlines(span.inner, inner)
    );
    cursor = span.end;
  }
  if (cursor < text.length) {
    append(plain(text.slice(cursor), style));
  }
  return out;
};
