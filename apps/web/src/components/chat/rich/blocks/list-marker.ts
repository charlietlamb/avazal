import type { RichTextBlock } from "@avazal/schema/chat/messages/rich-text";

type ListBlock = Extract<RichTextBlock, { readonly _tag: "List" }>;

const BULLETS = ["•", "◦", "▪"] as const;
const ALPHA_START = 97;
const ROMAN: readonly [number, string][] = [
  [10, "x"],
  [9, "ix"],
  [5, "v"],
  [4, "iv"],
  [1, "i"],
];

const roman = (value: number): string => {
  const step = ROMAN.find(([size]) => size <= value);
  return step === undefined ? "" : step[1] + roman(value - step[0]);
};

const orderedMarker = (indent: number, number: number) => {
  const level = indent % 3;
  if (level === 1) {
    return `${String.fromCharCode(ALPHA_START + ((number - 1) % 26))}.`;
  }
  return level === 2 ? `${roman(number)}.` : `${number}.`;
};

export const listMarker = (block: ListBlock, index: number) =>
  block.style === "ordered"
    ? orderedMarker(block.indent, index + 1 + (block.offset ?? 0))
    : BULLETS[block.indent % BULLETS.length];
