export type TextBlock =
  | {
      readonly kind: "paragraph";
      readonly blankLines: number;
      readonly text: string;
    }
  | {
      readonly kind: "list";
      readonly blankLines: number;
      readonly items: readonly string[];
    };

const PARAGRAPH_BREAK = /(\n[ \t]*\n[ \t\n]*)/;
const BULLET = /^\s*[–•*-]\s/;

const blockOf = (paragraph: string, blankLines: number): TextBlock => {
  const lines = paragraph.split("\n");
  return lines.length > 1 && lines.every((line) => BULLET.test(line))
    ? { kind: "list", blankLines, items: lines }
    : { kind: "paragraph", blankLines, text: paragraph };
};

const extraBlankLines = (separator: string) =>
  Math.max(0, (separator.match(/\n/g)?.length ?? 0) - 2);

export const textBlocks = (text: string): readonly TextBlock[] => {
  const parts = text.split(PARAGRAPH_BREAK);
  const blocks: TextBlock[] = [];
  let pending = 0;
  for (const [index, part] of parts.entries()) {
    if (index % 2 === 1) {
      pending += extraBlankLines(part);
    } else if (part.trim().length > 0) {
      blocks.push(blockOf(part, blocks.length === 0 ? 0 : pending));
      pending = 0;
    }
  }
  return blocks;
};
