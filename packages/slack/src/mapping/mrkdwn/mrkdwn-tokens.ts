import type { Inline, TextStyle } from "@avazal/schema/chat/messages/rich-text";
import { emoji } from "../rich-text/rich-text-inline";
import { angleInline } from "./mrkdwn-angle";

export type Marker = "*" | "_" | "~";

export type Token =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "code"; readonly text: string }
  | { readonly kind: "inline"; readonly inline: Inline }
  | {
      readonly kind: "marker";
      readonly char: Marker;
      readonly open: boolean;
      readonly close: boolean;
    };

export const MARKER_STYLE: Readonly<Record<Marker, keyof TextStyle>> = {
  "*": "bold",
  _: "italic",
  "~": "strike",
};
const WORD = /[\p{L}\p{N}]/u;
const SPACE = /\s/;
const EMOJI = /:([a-z0-9_+'-]+):(?::skin-tone-([2-6]):)?/y;

const isMarker = (char: string): char is Marker => char in MARKER_STYLE;
const isBoundary = (char: string | undefined) =>
  char === undefined || !WORD.test(char);
const isSpace = (char: string | undefined) =>
  char === undefined || SPACE.test(char);

interface Scan {
  readonly next: number;
  readonly token: Token;
}

type Scanner = (
  source: string,
  at: number,
  closes: Record<string, number>
) => Scan | null;

const charBefore = (source: string, at: number) =>
  at === 0 ? undefined : source.charAt(at - 1);

const enclosed =
  (close: string, make: (body: string) => Token): Scanner =>
  (source, at, closes) => {
    const known = closes[close];
    const end =
      known !== undefined && (known === -1 || known > at)
        ? known
        : source.indexOf(close, at + 1);
    closes[close] = end;
    return end > at + 1
      ? { token: make(source.slice(at + 1, end)), next: end + 1 }
      : null;
  };

const marker: Scanner = (source, at) => {
  const char = source.charAt(at);
  if (!isMarker(char)) {
    return null;
  }
  const before = charBefore(source, at);
  const after = source.charAt(at + 1) || undefined;
  return {
    token: {
      kind: "marker",
      char,
      open: isBoundary(before) && !isSpace(after),
      close: !isSpace(before) && isBoundary(after),
    },
    next: at + 1,
  };
};

const emojiCode: Scanner = (source, at) => {
  if (!isBoundary(charBefore(source, at))) {
    return null;
  }
  EMOJI.lastIndex = at;
  const match = EMOJI.exec(source);
  if (match === null) {
    return null;
  }
  const tone = match[2] === undefined ? undefined : Number(match[2]);
  return {
    token: { kind: "inline", inline: emoji(match[1] ?? "", tone) },
    next: EMOJI.lastIndex,
  };
};

const SCANNERS: Readonly<Record<string, Scanner>> = {
  "<": enclosed(">", (body) => ({ kind: "inline", inline: angleInline(body) })),
  "`": enclosed("`", (body) => ({ kind: "code", text: body })),
  "*": marker,
  _: marker,
  "~": marker,
  ":": emojiCode,
};

const pushText = (
  tokens: Token[],
  source: string,
  from: number,
  to: number
) => {
  if (to > from) {
    tokens.push({ kind: "text", text: source.slice(from, to) });
  }
};

export const tokenize = (source: string): readonly Token[] => {
  const tokens: Token[] = [];
  const closes: Record<string, number> = {};
  let textStart = 0;
  let at = 0;
  while (at < source.length) {
    const scan = SCANNERS[source.charAt(at)]?.(source, at, closes) ?? null;
    if (scan === null) {
      at += 1;
    } else {
      pushText(tokens, source, textStart, at);
      tokens.push(scan.token);
      at = scan.next;
      textStart = at;
    }
  }
  pushText(tokens, source, textStart, at);
  return tokens;
};
