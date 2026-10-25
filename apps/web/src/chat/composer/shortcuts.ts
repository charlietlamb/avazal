import { plainSpaces } from "@/chat/composer/chars";
import type { StyleKey } from "@/chat/composer/text-styles";

type BlockKind = "bullet" | "ordered" | "quote" | "code";

export interface BlockShortcut {
  readonly kind: BlockKind;
  readonly prefix: number;
}

const BLOCK_PREFIXES: readonly (readonly [RegExp, BlockKind])[] = [
  [/^[-*•] $/, "bullet"],
  [/^1[.)] $/, "ordered"],
  [/^> $/, "quote"],
  [/^```$/, "code"],
];

export const blockShortcut = (
  lineBeforeCaret: string
): BlockShortcut | null => {
  const text = plainSpaces(lineBeforeCaret);
  const match = BLOCK_PREFIXES.find(([pattern]) => pattern.test(text));
  return match === undefined ? null : { kind: match[1], prefix: text.length };
};

const MARKERS: Readonly<Record<string, StyleKey>> = {
  "*": "bold",
  _: "italic",
  "~": "strike",
  "`": "code",
};

export interface InlineShortcut {
  readonly inner: string;
  readonly start: number;
  readonly style: StyleKey;
}

const INLINE = /(?:^|[\s(])([*_~`])([^\s*_~`](?:[^*_~`\n]*[^\s*_~`])?)\1$/;

export const inlineShortcut = (
  textBeforeCaret: string
): InlineShortcut | null => {
  const text = plainSpaces(textBeforeCaret);
  const match = INLINE.exec(text);
  const marker = match?.[1];
  const inner = match?.[2];
  if (marker === undefined || inner === undefined) {
    return null;
  }
  const style = MARKERS[marker];
  return style === undefined
    ? null
    : { inner, style, start: text.length - inner.length - 2 };
};
