import type { RichTextBlock } from "@avazal/schema/chat/messages/rich-text";

type ListBlock = Extract<RichTextBlock, { readonly _tag: "List" }>;

const BULLETS = ["•", "◦", "▪"] as const;
const ALPHA_START = 97;
const ROMAN: readonly [number, string][] = [
  [1000, "m"],
  [900, "cm"],
  [500, "d"],
  [400, "cd"],
  [100, "c"],
  [90, "xc"],
  [50, "l"],
  [40, "xl"],
  [10, "x"],
  [9, "ix"],
  [5, "v"],
  [4, "iv"],
  [1, "i"],
];

const MAX_ROMAN = 3999;

const roman = (value: number): string => {
  if (value > MAX_ROMAN) {
    return String(value);
  }
  let rest = value;
  let numeral = "";
  for (const [size, digits] of ROMAN) {
    numeral += digits.repeat(Math.floor(rest / size));
    rest %= size;
  }
  return numeral;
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
