import type {
  RichText,
  RichTextBlock,
} from "@avazal/schema/chat/messages/rich-text";
import { type CodeInline, text } from "../rich-text/rich-text-inline";
import { decodeEntities } from "./mrkdwn-angle";
import { mrkdwnInlines } from "./mrkdwn-inline";

const FENCE = /```([\s\S]*?)```/g;
const QUOTE = /^(?:>|&gt;) ?/;
const EDGE_NEWLINES = /^\n+|\n+$/g;
const FENCE_EDGE = /^\n|\n$/g;
const ANGLE = /(<[^<>]+>)/;
const LIST_ITEM = /^([ \t]*)(?:([•◦▪-])|(\d{1,3})[.)]) +(\S.*)$/;
const NESTED_BULLETS: Readonly<Record<string, number>> = { "◦": 1, "▪": 2 };
const INDENT_SPACES = 4;

interface ListLine {
  readonly indent: number;
  readonly number: number | null;
  readonly text: string;
}

const indentOf = (lead: string, bullet: string | undefined) => {
  const tabs = lead.split("\t").length - 1;
  const spaces = lead.replaceAll("\t", "").length;
  const level = tabs + Math.floor(spaces / INDENT_SPACES);
  return Math.max(level, NESTED_BULLETS[bullet ?? ""] ?? 0);
};

const listLine = (line: string): ListLine | null => {
  const match = LIST_ITEM.exec(line);
  if (match === null) {
    return null;
  }
  const [, lead = "", bullet, digits, text = ""] = match;
  return {
    indent: indentOf(lead, bullet),
    number: digits === undefined ? null : Number(digits),
    text,
  };
};

const sameList = (block: RichTextBlock | undefined, item: ListLine) =>
  block?._tag === "List" &&
  block.indent === item.indent &&
  (block.style === "ordered") === (item.number !== null);

const listBlocks = (items: readonly ListLine[]): readonly RichTextBlock[] =>
  items.reduce<RichTextBlock[]>((blocks, item) => {
    const last = blocks.at(-1);
    const inlines = mrkdwnInlines(item.text);
    if (last?._tag === "List" && sameList(last, item)) {
      blocks[blocks.length - 1] = { ...last, items: [...last.items, inlines] };
      return blocks;
    }
    const offset = item.number === null ? 0 : Math.max(0, item.number - 1);
    blocks.push({
      _tag: "List",
      style: item.number === null ? "bullet" : "ordered",
      indent: item.indent,
      items: [inlines],
      ...(offset === 0 ? {} : { offset }),
    });
    return blocks;
  }, []);

const textBlocks = (lines: readonly string[]): readonly RichTextBlock[] => {
  const joined = lines.join("\n").replace(EDGE_NEWLINES, "");
  return joined === ""
    ? []
    : [{ _tag: "Section", inlines: mrkdwnInlines(joined) }];
};

const plainBlocks = (lines: readonly string[]): readonly RichTextBlock[] => {
  const blocks: RichTextBlock[] = [];
  let text: string[] = [];
  let list: ListLine[] = [];
  for (const line of lines) {
    const item = listLine(line);
    if (item === null) {
      blocks.push(...listBlocks(list));
      list = [];
      text.push(line);
    } else {
      blocks.push(...textBlocks(text));
      text = [];
      list.push(item);
    }
  }
  return [...blocks, ...listBlocks(list), ...textBlocks(text)];
};

interface LineGroup {
  readonly lines: readonly string[];
  readonly quote: boolean;
}

const groupLines = (source: string): readonly LineGroup[] =>
  source.split("\n").reduce<LineGroup[]>((groups, line) => {
    const quote = QUOTE.test(line);
    const content = line.replace(QUOTE, "");
    const last = groups.at(-1);
    if (last?.quote === quote) {
      groups[groups.length - 1] = { quote, lines: [...last.lines, content] };
    } else {
      groups.push({ quote, lines: [content] });
    }
    return groups;
  }, []);

const lineBlocks = (source: string): readonly RichTextBlock[] =>
  groupLines(source).flatMap((group): readonly RichTextBlock[] => {
    if (!group.quote) {
      return plainBlocks(group.lines);
    }
    const joined = group.lines.join("\n").replace(EDGE_NEWLINES, "");
    return joined === ""
      ? []
      : [{ _tag: "Quote", inlines: mrkdwnInlines(joined) }];
  });

const fencePart = (part: string): CodeInline | null => {
  if (!ANGLE.test(part)) {
    return part === "" ? null : text(decodeEntities(part));
  }
  const [inline] = mrkdwnInlines(part);
  return inline?._tag === "Link" ? inline : text(decodeEntities(part));
};

const codeBlock = (body: string): readonly RichTextBlock[] => {
  const inlines = body
    .replace(FENCE_EDGE, "")
    .split(ANGLE)
    .flatMap((part) => fencePart(part) ?? []);
  return inlines.length === 0 ? [] : [{ _tag: "Code", inlines }];
};

export const mrkdwnToRichText = (source: string): RichText => {
  const blocks: RichTextBlock[] = [];
  let at = 0;
  for (const match of source.matchAll(FENCE)) {
    blocks.push(...lineBlocks(source.slice(at, match.index)));
    blocks.push(...codeBlock(match[1] ?? ""));
    at = match.index + match[0].length;
  }
  blocks.push(...lineBlocks(source.slice(at)));
  return { blocks };
};

export const plainToRichText = (source: string): RichText => {
  const value = decodeEntities(source);
  return value === ""
    ? { blocks: [] }
    : { blocks: [{ _tag: "Section", inlines: [text(value)] }] };
};
