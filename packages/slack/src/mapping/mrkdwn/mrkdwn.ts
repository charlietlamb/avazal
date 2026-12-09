import type {
  RichText,
  RichTextBlock,
} from "@avazal/schema/chat/messages/rich-text";
import { unescapeMrkdwn } from "@avazal/search/text/slack";
import {
  type CodeInline,
  listIndent,
  text,
} from "../rich-text/rich-text-inline";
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
  return listIndent(Math.max(level, NESTED_BULLETS[bullet ?? ""] ?? 0));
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

const runsBy = <T, K>(
  items: readonly T[],
  keyOf: (item: T) => K
): readonly (readonly T[])[] => {
  const runs: T[][] = [];
  let lastKey: K | undefined;
  for (const item of items) {
    const key = keyOf(item);
    const last = runs.at(-1);
    if (last !== undefined && key === lastKey) {
      last.push(item);
    } else {
      runs.push([item]);
    }
    lastKey = key;
  }
  return runs;
};

const listKey = (item: ListLine) =>
  `${item.indent}:${item.number === null ? "bullet" : "ordered"}`;

const listBlock = (run: readonly ListLine[]): readonly RichTextBlock[] => {
  const [head] = run;
  if (head === undefined) {
    return [];
  }
  const offset = head.number === null ? 0 : Math.max(0, head.number - 1);
  return [
    {
      _tag: "List",
      style: head.number === null ? "bullet" : "ordered",
      indent: head.indent,
      items: run.map((item) => mrkdwnInlines(item.text)),
      ...(offset === 0 ? {} : { offset }),
    },
  ];
};

const joinedLines = (lines: readonly string[]) =>
  lines.join("\n").replace(EDGE_NEWLINES, "");

const textBlocks = (lines: readonly string[]): readonly RichTextBlock[] => {
  const joined = joinedLines(lines);
  return joined === ""
    ? []
    : [{ _tag: "Section", inlines: mrkdwnInlines(joined) }];
};

const isListLine = (line: string | ListLine): line is ListLine =>
  typeof line !== "string";

const plainBlocks = (lines: readonly string[]): readonly RichTextBlock[] =>
  runsBy(
    lines.map((line) => listLine(line) ?? line),
    isListLine
  ).flatMap((run) =>
    run.every(isListLine)
      ? runsBy(run, listKey).flatMap(listBlock)
      : textBlocks(run.filter((line) => typeof line === "string"))
  );

const quoteBlocks = (lines: readonly string[]): readonly RichTextBlock[] => {
  const joined = joinedLines(lines);
  return joined === ""
    ? []
    : [{ _tag: "Quote", inlines: mrkdwnInlines(joined) }];
};

const lineBlocks = (source: string): readonly RichTextBlock[] =>
  runsBy(source.split("\n"), (line) => QUOTE.test(line)).flatMap((run) =>
    QUOTE.test(run[0] ?? "")
      ? quoteBlocks(run.map((line) => line.replace(QUOTE, "")))
      : plainBlocks(run)
  );

const fencePart = (part: string): CodeInline | null => {
  if (!ANGLE.test(part)) {
    return part === "" ? null : text(unescapeMrkdwn(part));
  }
  const [inline] = mrkdwnInlines(part);
  return inline?._tag === "Link" ? inline : text(unescapeMrkdwn(part));
};

const codeBlock = (body: string): readonly RichTextBlock[] => {
  const inlines = body
    .replace(FENCE_EDGE, "")
    .split(ANGLE)
    .flatMap((part) => fencePart(part) ?? []);
  return inlines.length === 0 ? [] : [{ _tag: "Code", inlines }];
};

export const mrkdwnToRichText = (source: string): RichText => {
  const parts: (readonly RichTextBlock[])[] = [];
  let at = 0;
  for (const match of source.matchAll(FENCE)) {
    parts.push(lineBlocks(source.slice(at, match.index)));
    parts.push(codeBlock(match[1] ?? ""));
    at = match.index + match[0].length;
  }
  parts.push(lineBlocks(source.slice(at)));
  return { blocks: parts.flat() };
};

export const plainToRichText = (source: string): RichText => {
  const value = unescapeMrkdwn(source);
  return value === ""
    ? { blocks: [] }
    : { blocks: [{ _tag: "Section", inlines: [text(value)] }] };
};
