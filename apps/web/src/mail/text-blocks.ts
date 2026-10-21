export type TextBlock =
  | { readonly kind: "paragraph"; readonly text: string }
  | { readonly kind: "list"; readonly items: readonly string[] };

const PARAGRAPH_BREAK = /\n[ \t]*\n+/;
const BULLET = /^\s*[–•*-]\s/;

const blockOf = (paragraph: string): TextBlock => {
  const lines = paragraph.split("\n");
  return lines.length > 1 && lines.every((line) => BULLET.test(line))
    ? { kind: "list", items: lines }
    : { kind: "paragraph", text: paragraph };
};

export const textBlocks = (text: string): readonly TextBlock[] =>
  text
    .split(PARAGRAPH_BREAK)
    .filter((paragraph) => paragraph.trim().length > 0)
    .map(blockOf);
