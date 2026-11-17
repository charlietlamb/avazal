import type { RichTextBlock } from "@avazal/schema/chat/messages/rich-text";

type ListBlock = Extract<RichTextBlock, { readonly _tag: "List" }>;

const BULLETS = ["•", "◦", "▪"] as const;
const ALPHA_START = 97;
const MAX_ROMAN = 3999;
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

const alpha = (value: number): string =>
  (value > 26 ? alpha(Math.floor((value - 1) / 26)) : "") +
  String.fromCharCode(ALPHA_START + ((value - 1) % 26));

const roman = (value: number): string => {
  const step = ROMAN.find(([size]) => size <= value);
  return step === undefined ? "" : step[1] + roman(value - step[0]);
};

const orderedMarker = (indent: number, number: number) => {
  const level = indent % 3;
  if (level === 1) {
    return `${alpha(number)}.`;
  }
  return level === 2 && number <= MAX_ROMAN
    ? `${roman(number)}.`
    : `${number}.`;
};

export const listMarker = (block: ListBlock, index: number) =>
  block.style === "ordered"
    ? orderedMarker(block.indent, index + 1 + (block.offset ?? 0))
    : BULLETS[block.indent % BULLETS.length];
