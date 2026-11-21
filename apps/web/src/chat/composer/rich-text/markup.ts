import type {
  Inline,
  RichText,
  RichTextBlock,
} from "@avazal/schema/chat/messages/rich-text";
import { plainSpaces } from "@/chat/composer/editor/chars";
import { parseInlines } from "@/chat/composer/rich-text/markup-inline";

export type BlockKind = "bullet" | "ordered" | "quote" | "code";

const TYPED_PREFIXES: readonly (readonly [RegExp, BlockKind])[] = [
  [/^[-*•] $/, "bullet"],
  [/^1[.)] $/, "ordered"],
  [/^> $/, "quote"],
  [/^```$/, "code"],
];

export const blockShortcut = (lineBeforeCaret: string): BlockKind | null =>
  TYPED_PREFIXES.find(([pattern]) =>
    pattern.test(plainSpaces(lineBeforeCaret))
  )?.[1] ?? null;

const FENCE = "```";
const LIST_ITEM = /^( *)(?:([-*•])|\d+[.)])\s+(.*)$/;
const QUOTE_LINE = /^>\s?(.*)$/;
const INDENT_WIDTH = 2;
const NEWLINE: Inline = { _tag: "Text", text: "\n" };

const lineBlock = (line: string): RichTextBlock => {
  const quote = QUOTE_LINE.exec(line);
  if (quote !== null) {
    return { _tag: "Quote", inlines: parseInlines(quote[1] ?? "") };
  }
  const item = LIST_ITEM.exec(line);
  if (item !== null) {
    return {
      _tag: "List",
      style: item[2] === undefined ? "ordered" : "bullet",
      indent: Math.floor((item[1] ?? "").length / INDENT_WIDTH),
      items: [parseInlines(item[3] ?? "")],
    };
  }
  return { _tag: "Section", inlines: parseInlines(line) };
};

const merged = (
  previous: RichTextBlock,
  next: RichTextBlock
): RichTextBlock | null => {
  if (previous._tag === "List" && next._tag === "List") {
    return previous.style === next.style && previous.indent === next.indent
      ? { ...previous, items: [...previous.items, ...next.items] }
      : null;
  }
  if (
    (previous._tag === "Section" && next._tag === "Section") ||
    (previous._tag === "Quote" && next._tag === "Quote")
  ) {
    return {
      ...previous,
      inlines: [...previous.inlines, NEWLINE, ...next.inlines],
    };
  }
  return null;
};

const nestedUnder = (
  previous: RichTextBlock | undefined,
  block: RichTextBlock
): RichTextBlock =>
  block._tag === "List"
    ? {
        ...block,
        indent: Math.min(
          block.indent,
          previous?._tag === "List" ? previous.indent + 1 : 0
        ),
      }
    : block;

const append = (blocks: RichTextBlock[], next: RichTextBlock) => {
  const previous = blocks.at(-1);
  const block = nestedUnder(previous, next);
  const joined = previous === undefined ? null : merged(previous, block);
  if (joined === null) {
    blocks.push(block);
  } else {
    blocks[blocks.length - 1] = joined;
  }
};

interface Fence {
  readonly code: string;
  readonly line: number;
  readonly rest: string;
}

const fenceFrom = (
  lines: readonly string[],
  line: number,
  opened: string
): Fence | null => {
  const sameLine = opened.indexOf(FENCE);
  if (sameLine !== -1) {
    return {
      code: opened.slice(0, sameLine),
      line,
      rest: opened.slice(sameLine + FENCE.length),
    };
  }
  const body = opened === "" ? [] : [opened];
  for (let at = line + 1; at < lines.length; at += 1) {
    const text = lines[at] ?? "";
    const close = text.indexOf(FENCE);
    if (close === -1) {
      body.push(text);
      continue;
    }
    const last = text.slice(0, close);
    return {
      code: [...body, ...(last === "" ? [] : [last])].join("\n"),
      line: at,
      rest: text.slice(close + FENCE.length),
    };
  }
  return null;
};

export const parseMarkup = (text: string): RichText => {
  const blocks: RichTextBlock[] = [];
  const lines = text.replaceAll("\r\n", "\n").split("\n");
  let line = 0;
  let pending = lines[0] ?? "";
  while (line < lines.length) {
    const open = pending.indexOf(FENCE);
    const fence =
      open === -1
        ? null
        : fenceFrom(lines, line, pending.slice(open + FENCE.length));
    if (fence === null) {
      append(blocks, lineBlock(pending));
      line += 1;
      pending = lines[line] ?? "";
      continue;
    }
    const before = pending.slice(0, open);
    if (before.trim() !== "") {
      append(blocks, lineBlock(before));
    }
    if (fence.code.trim() !== "") {
      blocks.push({
        _tag: "Code",
        inlines: [{ _tag: "Text", text: fence.code }],
      });
    }
    line = fence.rest.trim() === "" ? fence.line + 1 : fence.line;
    pending = line === fence.line ? fence.rest : (lines[line] ?? "");
  }
  return { blocks };
};

const formatted = (inline: Inline) =>
  inline._tag === "Link" ||
  (inline._tag === "Text" && inline.style !== undefined);

export const hasFormatting = (content: RichText) =>
  content.blocks.some(
    (block) => block._tag !== "Section" || block.inlines.some(formatted)
  );
